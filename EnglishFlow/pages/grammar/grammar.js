import { data } from '../../scripts/data.js';
import { href } from '../../scripts/navigation.js';
import { saveLessonStep, setLessonDone } from '../../scripts/progress.js';
import { fromRow, shuffle } from '../../scripts/quiz-engine.js';
import { el, icon, button, card, badge, header, progressBar, question, cap } from '../../scripts/ui.js';
import { LEVELS } from '../../scripts/storage.js';
import { heading, table, flowChart, filterBar, countOptions } from '../../scripts/visuals.js';

let levelFilter = null;
let mode = 'cards';

export async function render(view, context) {
  const lessons = await data('grammar');
  const lesson = lessons.find((l) => l.id === context.detail);
  if (lesson) return renderLesson(view, lessons, lesson, context.state);

  const { state } = context;
  levelFilter ||= state.prefs.level;
  const results = el('div');
  const status = (l) => (state.lessons[l.id]?.done ? 'Completed' : state.lessons[l.id] ? 'In progress' : 'Not started');
  const tone = { Completed: 'good', 'In progress': 'warn', 'Not started': '' };
  const draw = () => {
    const found = lessons.filter((l) => levelFilter === 'all' || l.level === levelFilter);
    results.replaceChildren(mode === 'table'
      ? table({ head: ['Lesson', 'Level', 'Status'], rows: found.map((l) => [el('a', { href: href('grammar', l.id) }, l.title), cap(l.level), status(l)]) }, 'Grammar lessons')
      : el('div', { class: 'grid' }, found.map((l) => el('a', { class: 'card tile', href: href('grammar', l.id) },
        badge(status(l), tone[status(l)]), el('h2', {}, l.title), el('p', { class: 'muted' }, l.summary)))));
  };
  view.append(
    header('Grammar', `${lessons.filter((l) => state.lessons[l.id]?.done).length} of ${lessons.length} lessons completed`),
    filterBar({
      selects: [{ label: 'Level', options: countOptions(lessons, 'All levels', LEVELS, (l) => l.level, cap), selected: levelFilter, onSelect: (value) => { levelFilter = value; draw(); } }],
      mode,
      onMode: (value) => { mode = value; draw(); },
    }),
    results);
  draw();
}

function renderLesson(view, lessons, lesson, state) {
  const saved = state.lessons[lesson.id];
  let done = Boolean(saved?.done);

  const line = (name, tone, ...children) => el('li', { class: `mark ${tone}` }, icon(name), el('div', {}, ...children));
  const list = (...items) => el('ul', { class: 'marks' }, items);
  const steps = [
    ['Explanation', 'info', () => [
      el('p', { class: 'intro' }, lesson.explanation),
      heading('workflow', lesson.flow.title), flowChart(lesson.flow),
      heading('table', 'At a glance'), table(lesson.table, `${lesson.title} summary`),
      heading('list-checks', 'Grammar rules'), list(lesson.rules.map((r) => line('check', 'info', r)))]],
    ['Examples', 'list-checks', () => [
      heading('circle-check', 'Correct examples'), list(lesson.correct.map((t) => line('circle-check', 'good', t))),
      heading('circle-x', 'Incorrect examples'),
      list(lesson.incorrect.map(([wrong, right, why]) => line('circle-x', 'bad',
        el('p', { class: 'bad' }, el('span', { class: 'sr-only' }, 'Incorrect: '), el('s', {}, wrong)),
        el('p', { class: 'good' }, el('span', { class: 'sr-only' }, 'Correct: '), right),
        el('p', { class: 'muted' }, why))))]],
    ['Real-life usage', 'lightbulb', () => [list(lesson.usage.map((u) => line('lightbulb', 'info', u)))]],
    ['Practice', 'pencil', () => lesson.practice.map((row, i) => {
      const q = fromRow(row);
      return question({ ...q, options: shuffle(q.options) }, null, i + 1);
    })],
  ];

  let step = Math.min(saved?.step ?? 0, steps.length - 1);
  const body = card();
  const tabs = el('div', { class: 'chips', role: 'group', 'aria-label': 'Lesson sections' });
  const bar = el('div');
  const actions = el('div', { class: 'row between' });
  // Keep each section's DOM so practice answers survive moving between tabs.
  const built = [];

  function show(index) {
    step = index;
    built[step] ||= el('div', { class: 'stack' }, el('h2', { class: 'heading' }, icon(steps[step][1], 20), steps[step][0]), steps[step][2]());
    body.replaceChildren(built[step]);
    tabs.replaceChildren(...steps.map(([name, symbol], i) => el('button', { type: 'button', class: 'chip with-icon', 'aria-pressed': String(i === step), onclick: () => show(i) }, icon(symbol, 14), name)));
    bar.replaceChildren(progressBar(Math.round(((step + 1) / steps.length) * 100), 'Lesson position'));
    drawActions();
    saveLessonStep(lesson.id, step);
  }

  function drawActions() {
    const next = lessons[lessons.indexOf(lesson) + 1];
    actions.replaceChildren(
      el('div', { class: 'row' },
        button('Previous', { iconName: 'chevron-left', disabled: step === 0, onclick: () => show(step - 1) }),
        button('Next section', { iconName: 'chevron-right', disabled: step === steps.length - 1, onclick: () => show(step + 1) })),
      el('div', { class: 'row' },
        button(done ? 'Completed (undo)' : 'Mark as completed', {
          kind: done ? '' : 'primary',
          iconName: 'check',
          onclick: async () => {
            done = !done;
            await setLessonDone(lesson.id, lesson.title, done);
            drawActions();
          },
        }),
        done && next && el('a', { class: 'btn primary', href: href('grammar', next.id) }, 'Next lesson', icon('arrow-right', 16))));
  }

  view.classList.add('narrow');
  view.append(
    el('a', { href: href('grammar') }, 'All grammar lessons'),
    header(lesson.title, lesson.summary),
    badge(cap(lesson.level), 'accent'),
    tabs, bar, body, actions);
  show(step);
}
