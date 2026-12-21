// Checks for AI replies: models sometimes wrap JSON in text or return the wrong shape.
const BAD = 'The AI returned an unexpected format. Try again or pick another model.';
const str = (v) => typeof v === 'string' && v.trim().length > 0;

export function parseJson(text) {
  const s = String(text);
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error(BAD);
  try { return JSON.parse(s.slice(start, end + 1)); } catch { throw new Error(BAD); }
}

export function validateQuiz(data, count) {
  const questions = (Array.isArray(data?.questions) ? data.questions : []).filter((q) => str(q?.question)
    && Array.isArray(q.options) && q.options.length === 4 && q.options.every(str)
    && new Set(q.options).size === 4 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4);
  if (!questions.length) throw new Error(BAD);
  return questions.slice(0, count).map((q) => ({ question: q.question, options: q.options, answer: q.answer, explanation: str(q.explanation) ? q.explanation : '' }));
}

export function validateInterview(data) {
  const list = (Array.isArray(data?.questions) ? data.questions : []).filter((q) => str(q?.q) && str(q?.a));
  if (!list.length) throw new Error(BAD);
  return list.map((q) => ({ q: q.q, a: q.a }));
}

export function validateEvaluation(data) {
  const score = Number(data?.score);
  if (!Number.isFinite(score) || !str(data?.feedback)) throw new Error(BAD);
  return { score: Math.min(10, Math.max(0, Math.round(score))), feedback: data.feedback, better: str(data.better) ? data.better : '' };
}
