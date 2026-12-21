import { el, button, clear, percent } from '../utils/helpers.js';
import { card, bar, loading, errorBox, select, field } from '../components/ui.js';
import { categories } from '../services/lessons.js';
import { offlineQuiz, aiQuiz } from '../services/quiz.js';
import { loadProgress, addQuizResult } from '../services/storage.js';

export const title = 'Quiz';

function play(root, questions, topicName) {
  let index = 0;
  let score = 0;
  const show = () => {
    clear(root);
    const q = questions[index];
    const after = el('div', 'page flush');
    const options = q.options.map((text, i) => button(text, () => {
      options.forEach((o, j) => { o.disabled = true; if (j === q.answer) o.classList.add('right'); });
      if (i === q.answer) score++; else options[i].classList.add('wrong');
      const last = index === questions.length - 1;
      after.append(card(el('strong', null, i === q.answer ? 'Correct' : `Not quite. Answer: ${q.options[q.answer]}`), el('p', null, q.explanation)),
        button(last ? 'See score' : 'Next question', async () => {
          if (!last) { index++; show(); return; }
          await addQuizResult({ topic: topicName, score, total: questions.length });
          clear(root).append(card(el('h2', null, `You scored ${score} of ${questions.length}`), bar(percent(score, questions.length)), el('span', 'muted', 'Saved to your quiz history.')),
            button('Back to quizzes', () => setup(clear(root)), 'btn primary'));
        }, 'btn primary'));
      after.lastChild.scrollIntoView({ block: 'end' });
    }, 'option'));
    root.append(el('span', 'muted', `Question ${index + 1} of ${questions.length} · ${topicName}`), bar(percent(index, questions.length)), el('h2', null, q.question), ...options, after);
  };
  show();
}

async function setup(root) {
  const [cats, p] = await Promise.all([categories(), loadProgress()]);
  const status = el('div');

  root.append(card(el('strong', null, 'Daily quiz'), el('span', 'muted', '5 questions from the lessons. Works offline.'),
    button('Start daily quiz', async () => play(root, await offlineQuiz(null, 5), 'Daily quiz'), 'btn primary')));

  const topic = el('input');
  topic.type = 'text';
  topic.maxLength = 100;
  topic.placeholder = 'Or type any topic (AI only)';
  topic.setAttribute('aria-label', 'Custom topic');
  const cat = select(cats.map((c) => [c.id, c.name]));
  const count = select([['5', '5 questions'], ['10', '10 questions']]);
  const level = select([['Beginner', 'Beginner'], ['Intermediate', 'Intermediate'], ['Advanced', 'Advanced']]);
  const catName = () => cats.find((c) => c.id === cat.value).name;

  const ai = button('Generate with AI', async () => {
    const name = topic.value.trim() || catName();
    ai.disabled = true;
    clear(status).append(loading('Writing questions…'));
    try {
      const questions = await aiQuiz(name, Number(count.value), level.value);
      if (status.isConnected) play(root, questions, `${name} (${level.value})`);
    } catch (err) {
      clear(status).append(errorBox(err.message, () => ai.click()));
      ai.disabled = false;
    }
  }, 'btn primary grow');
  const offline = button('Offline quiz', async () => play(root, await offlineQuiz(cat.value, Number(count.value)), catName()), 'btn grow');
  const buttons = el('div', 'row');
  buttons.append(ai, offline);
  root.append(card(el('strong', null, 'Custom quiz'), field('Category', cat), topic, field('Length', count), field('Difficulty (AI only)', level), buttons, status));

  root.append(el('h3', null, 'History'));
  for (const h of p.quizzes.slice(0, 10)) {
    root.append(card(el('strong', null, `${h.score}/${h.total} · ${h.topic}`), el('span', 'muted', new Date(h.date).toLocaleString())));
  }
  if (!p.quizzes.length) root.append(el('p', 'muted', 'No quizzes taken yet.'));
}

export async function render(root, params) {
  if (params.daily) play(root, await offlineQuiz(null, 5), 'Daily quiz');
  else await setup(root);
}
