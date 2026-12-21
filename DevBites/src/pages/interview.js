import { el, button, clear } from '../utils/helpers.js';
import { card, loading, errorBox, select, field } from '../components/ui.js';
import { markdown } from '../components/markdown.js';
import { interviewBank } from '../services/lessons.js';
import { chat } from '../services/openrouter.js';
import { parseJson, validateInterview, validateEvaluation } from '../utils/validators.js';

export const title = 'Interview prep';

const extra = {}; // AI questions, kept while the popup is open

export async function render(root) {
  const bank = await interviewBank();
  const list = el('div', 'page flush');
  const status = el('div');
  const topic = select(bank.map((t) => [t.id, t.name]), bank[0].id, () => draw());

  function question({ q, a }) {
    const answer = el('textarea');
    answer.maxLength = 4000;
    answer.placeholder = 'Type your answer…';
    answer.setAttribute('aria-label', `Your answer to: ${q}`);
    const result = el('div');
    const model = card(el('h3', null, 'Model answer'), el('p', null, a));
    model.hidden = true;
    const check = button('Evaluate with AI', async () => {
      if (!answer.value.trim()) { clear(result).append(el('p', 'muted', 'Write an answer first.')); return; }
      check.disabled = true;
      clear(result).append(loading('Reviewing your answer…'));
      try {
        const reply = await chat([
          { role: 'system', content: 'You are a fair technical interviewer. Reply with JSON only.' },
          { role: 'user', content: `Question: ${q}\nCandidate answer: ${answer.value.trim()}\nJSON format: {"score":0-10,"feedback":"what was good and what is missing","better":"a stronger answer"}` },
        ], { json: true });
        const e = validateEvaluation(parseJson(reply));
        clear(result).append(card(el('strong', null, `Score: ${e.score}/10`), markdown(e.feedback), e.better && el('h3', null, 'Stronger answer'), e.better && markdown(e.better)));
      } catch (err) {
        clear(result).append(errorBox(err.message, () => check.click()));
      }
      check.disabled = false;
    }, 'btn primary');
    const actions = el('div', 'row');
    actions.append(check, button('Show answer', () => { model.hidden = !model.hidden; }));
    return card(el('strong', null, q), answer, actions, result, model);
  }

  function draw() {
    const t = bank.find((x) => x.id === topic.value);
    clear(status);
    clear(list).append(...[...t.questions, ...(extra[t.id] || [])].map(question));
  }

  const more = button('Generate more questions with AI', async () => {
    const t = bank.find((x) => x.id === topic.value);
    more.disabled = true;
    clear(status).append(loading('Writing questions…'));
    try {
      const reply = await chat([
        { role: 'system', content: 'You write realistic technical interview questions. Reply with JSON only.' },
        { role: 'user', content: `Write 5 new ${t.name} interview questions, different from: ${[...t.questions, ...(extra[t.id] || [])].map((x) => x.q).join(' | ')}. JSON format: {"questions":[{"q":"question","a":"short model answer"}]}` },
      ], { json: true });
      const added = validateInterview(parseJson(reply));
      extra[t.id] = [...(extra[t.id] || []), ...added];
      clear(status);
      if (topic.value === t.id) list.append(...added.map(question));
    } catch (err) {
      clear(status).append(errorBox(err.message, () => more.click()));
    }
    more.disabled = false;
  });

  root.append(field('Topic', topic), list, more, status);
  draw();
}
