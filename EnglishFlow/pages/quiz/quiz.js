import { data } from '../../scripts/data.js';
import { saveAttempt, percent } from '../../scripts/progress.js';
import { fromRow, createSession, current, submit, next, score } from '../../scripts/quiz-engine.js';
import { el, button, card, badge, chips, header, progressBar, question } from '../../scripts/ui.js';

let size = 5;

export async function render(view) {
  const categories = await data('quiz');
  view.classList.add('narrow');

  function menu() {
    view.replaceChildren(
      header('Daily Quiz', 'Choose a length and a category.'),
      chips('Quiz length', [[5, '5 questions'], [10, '10 questions']], size, (value) => { size = value; }),
      el('div', { class: 'grid' },
        [{ id: 'mixed', title: 'Mixed practice', questions: categories.flatMap((c) => c.questions) }, ...categories].map((c) => el('section', { class: 'card' },
          el('h2', {}, c.title),
          el('p', { class: 'muted' }, `${c.questions.length} questions available`),
          button('Start', { kind: 'primary', iconName: 'play', 'aria-label': `Start ${c.title} quiz`, onclick: () => start(c) })))));
  }

  function start(category) {
    runQuiz(view, { id: category.id, title: category.title, questions: category.questions.map(fromRow) }, size, menu);
  }

  menu();
}

/** Runs one quiz inside `view`. Shared with the vocabulary practice quiz. */
export function runQuiz(view, { id, title, questions }, length, onExit) {
  const session = createSession(questions, length);
  const total = session.questions.length;

  function ask() {
    const action = el('div', { class: 'row' });
    const box = question(current(session), (choice) => {
      submit(session, choice);
      const last = session.index === total - 1;
      const forward = button(last ? 'See my score' : 'Next question', {
        kind: 'primary',
        iconName: 'arrow-right',
        onclick: () => (next(session) ? ask() : finish()),
      });
      action.append(forward);
      forward.focus();
    });
    view.replaceChildren(
      header(`${title} quiz`, `Question ${session.index + 1} of ${total}`),
      progressBar(percent(session.index, total), 'Quiz progress'),
      card(box, action),
      button('Quit quiz', { onclick: onExit }));
  }

  async function finish() {
    const points = score(session);
    await saveAttempt(id, title, points, total);
    const review = el('div', { class: 'stack' });
    view.replaceChildren(
      header('Quiz complete', title),
      card(
        el('p', { class: 'stat' }, `${points} / ${total}`),
        el('p', {}, `Score: ${percent(points, total)}%`),
        progressBar(percent(points, total), 'Score'),
        el('div', { class: 'row' },
          button('Retry quiz', { kind: 'primary', iconName: 'rotate-ccw', onclick: () => runQuiz(view, { id, title, questions }, length, onExit) }),
          button('Review answers', {
            iconName: 'eye',
            onclick: () => review.replaceChildren(...session.questions.map((q, i) => {
              const item = question(q, null, i + 1);
              item.reveal(session.answers[i]);
              return card(badge(session.answers[i] === q.correct ? 'Correct' : 'Incorrect', session.answers[i] === q.correct ? 'good' : 'warn'), item);
            })),
          }),
          button('Choose another quiz', { onclick: onExit }))),
      review);
  }

  ask();
}
