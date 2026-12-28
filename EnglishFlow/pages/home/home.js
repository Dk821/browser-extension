import { data } from '../../scripts/data.js';
import { href } from '../../scripts/navigation.js';
import { streak, dayKey, dailyIndex, percent, quizStats } from '../../scripts/progress.js';
import { el, icon, card, badge, progressBar, empty, cap } from '../../scripts/ui.js';

const formatDate = (time) => new Date(time).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const go = (page, label, detail) => el('a', { class: 'btn', href: href(page, detail) }, label, icon('arrow-right', 16));
const heading = (name, text) => el('div', { class: 'row' }, icon(name), el('h2', {}, text));
const dayWord = (n) => (n === 1 ? 'day' : 'days');

export async function render(view, { state }) {
  const [lessons, words] = await Promise.all([data('grammar'), data('vocabulary')]);
  const done = lessons.filter((l) => state.lessons[l.id]?.done).length;
  const today = state.days[dayKey()] || 0;
  const quiz = quizStats(state.attempts);
  const days = streak(state.days);
  const hour = new Date().getHours();

  const last = lessons.find((l) => l.id === state.lastLesson && !state.lessons[l.id]?.done);
  const unfinished = lessons.find((l) => state.lessons[l.id] && !state.lessons[l.id].done);
  const fresh = lessons.find((l) => l.level === state.prefs.level && !state.lessons[l.id]?.done)
    || lessons.find((l) => !state.lessons[l.id]?.done);
  const resume = last || unfinished || fresh;

  const pool = words.filter((w) => w.level === state.prefs.level);
  const word = pool[dailyIndex(pool.length)];

  view.append(
    el('header', { class: 'page-head' },
      el('h1', {}, hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'),
      el('p', { class: 'muted' }, `Your level: ${cap(state.prefs.level)}. A little English every day adds up.`)),
    el('div', { class: 'grid' },
      card(heading('target', 'Today'),
        el('p', { class: 'stat' }, `${today} / ${state.prefs.goal}`),
        progressBar(percent(today, state.prefs.goal), 'Daily learning goal'),
        el('p', { class: 'muted' }, today >= state.prefs.goal ? 'Daily goal reached. Well done!' : `${state.prefs.goal - today} more ${state.prefs.goal - today === 1 ? 'activity' : 'activities'} to reach your goal.`),
        el('p', { class: 'row' }, icon('flame', 16), `${days} ${dayWord(days)} streak`)),
      card(heading('play', 'Continue learning'),
        resume ? [badge(cap(resume.level), 'accent'), el('h3', {}, resume.title), el('p', { class: 'muted' }, state.lessons[resume.id] ? 'Pick up where you stopped.' : 'Your next lesson.'), go('grammar', state.lessons[resume.id] ? 'Resume lesson' : 'Start lesson', resume.id)]
          : [el('p', {}, 'You have completed every grammar lesson.'), go('quiz', 'Take a quiz')]),
      card(heading('book-open', 'Grammar progress'),
        el('p', { class: 'stat' }, `${percent(done, lessons.length)}%`),
        ['beginner', 'intermediate', 'advanced'].map((level) => {
          const all = lessons.filter((l) => l.level === level);
          const n = all.filter((l) => state.lessons[l.id]?.done).length;
          return el('div', {}, el('div', { class: 'row between' }, el('span', {}, cap(level)), el('span', { class: 'muted' }, `${n}/${all.length}`)), progressBar(percent(n, all.length), `${level} grammar`));
        })),
      card(heading('trophy', 'Quiz performance'),
        quiz.count
          ? [el('p', { class: 'stat' }, `${quiz.average}%`), el('p', { class: 'muted' }, `Average over ${quiz.count} ${quiz.count === 1 ? 'quiz' : 'quizzes'} · best ${quiz.best}%`),
            el('p', {}, `Recent: ${quiz.recent.map((a) => `${a.score}/${a.total}`).join(', ')}`)]
          : empty('No quizzes taken yet.'),
        go('quiz', 'Take a quiz')),
      card(heading('library', 'Vocabulary'),
        el('p', { class: 'stat' }, `${state.learned.length} / ${words.length}`),
        el('p', { class: 'muted' }, `words learned · ${state.favorites.length} ${state.favorites.length === 1 ? 'favourite' : 'favourites'}`),
        progressBar(percent(state.learned.length, words.length), 'Words learned'),
        go('vocabulary', 'Open vocabulary')),
      card(heading('star', 'Word of the Day'),
        el('h3', {}, word.word), el('p', {}, word.definition), el('p', { class: 'muted' }, `“${word.example}”`),
        go('vocabulary', 'Details', 'today'))),
    el('div', { class: 'grid' },
      card(heading('clock', 'Recent activity'),
        state.activity.length
          ? el('ul', {}, state.activity.slice(0, 6).map((a) => el('li', {}, a.label, el('span', { class: 'muted' }, ` · ${formatDate(a.t)}`))))
          : empty('Your completed lessons, quizzes and words will appear here.')),),
  );
}
