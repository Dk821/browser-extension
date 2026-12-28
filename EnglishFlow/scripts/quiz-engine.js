// Pure quiz logic: no DOM, so it can be tested with Node.

export function shuffle(list, random = Math.random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Data rows are [question, correct, wrong, wrong, wrong, explanation]. */
export function fromRow([question, correct, a, b, c, explanation]) {
  return { question, correct, options: [correct, a, b, c], explanation };
}

export function createSession(questions, size, random = Math.random) {
  const picked = shuffle(questions, random).slice(0, size)
    .map((q) => ({ ...q, options: shuffle(q.options, random) }));
  return { questions: picked, index: 0, answers: [] };
}

export const current = (session) => session.questions[session.index];

/** Records one answer per question and reports whether it was correct. */
export function submit(session, choice) {
  if (session.answers[session.index] === undefined) session.answers[session.index] = choice;
  return session.answers[session.index] === current(session).correct;
}

export function next(session) {
  if (session.index >= session.questions.length - 1) return false;
  session.index += 1;
  return true;
}

export const score = (session) => session.questions.filter((q, i) => session.answers[i] === q.correct).length;

export const sameSentence = (words, answer) => {
  const tidy = (s) => s.toLowerCase().replace(/[.,!?;]/g, '').replace(/\s+/g, ' ').trim();
  return tidy(words.join(' ')) === tidy(answer);
};
