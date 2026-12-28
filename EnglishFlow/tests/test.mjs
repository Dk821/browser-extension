// Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fromRow, createSession, submit, next, score, current, sameSentence } from '../scripts/quiz-engine.js';
import { sanitize, defaults } from '../scripts/storage.js';
import { streak, dayKey, quizStats, log } from '../scripts/progress.js';
import { validRows, mergeRows } from '../scripts/remote.js';
import { PAGES, parseHash } from '../scripts/navigation.js';

const json = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url)));
const unique = (list, what) => assert.equal(new Set(list).size, list.length, `duplicate ${what}`);
const goodRow = (row, where) => {
  assert.equal(row.length, 6, `${where}: ${row[0]}`);
  assert.ok(row.every((c) => typeof c === 'string' && c.trim()), `${where}: empty cell in ${row[0]}`);
  unique(row.slice(1, 5), `option in ${where}: ${row[0]}`);
};

test('grammar lessons are complete', () => {
  const lessons = json('grammar');
  unique(lessons.map((l) => l.id), 'lesson id');
  for (const l of lessons) {
    for (const key of ['title', 'summary', 'explanation']) assert.ok(l[key], `${l.id}.${key}`);
    for (const key of ['rules', 'correct', 'incorrect', 'usage', 'practice']) assert.ok(l[key]?.length, `${l.id}.${key}`);
    l.incorrect.forEach((x) => assert.equal(x.length, 3, l.id));
    l.practice.forEach((r) => goodRow(r, l.id));
    assert.ok(l.table.rows.every((r) => r.length === l.table.head.length), `${l.id}: table row length`);
    assert.ok(l.flow.title && l.flow.items.every((i) => i.length === 2), `${l.id}: flow`);
    assert.ok(l.flow.type === 'steps' || (l.flow.type === 'choose' && l.flow.otherwise), `${l.id}: flow type`);
  }
});

test('every quiz category can fill a 10-question quiz', () => {
  const categories = json('quiz');
  assert.equal(categories.length, 7);
  for (const c of categories) {
    assert.ok(c.questions.length >= 10, c.id);
    c.questions.forEach((r) => goodRow(r, c.id));
    unique(c.questions.map((r) => r[0]), `question in ${c.id}`);
  }
});

test('other datasets have the expected shape', () => {
  const conversations = json('conversations');
  assert.equal(new Set(conversations.map((c) => c.category)).size, 10);
  for (const c of conversations) {
    assert.ok(c.title && c.situation && c.expressions.length && c.alternatives.length && c.styles.length, c.id);
    assert.ok(c.lines.every((l) => l.length === 3 && (l[0] === 'A' || l[0] === 'B')), c.id);
  }
  const words = json('vocabulary');
  unique(words.map((w) => w.word), 'word');
  for (const level of ['beginner', 'intermediate', 'advanced']) assert.ok(words.filter((w) => w.level === level).length >= 5);
  assert.ok(json('idioms').every((r) => r.length === 4 && r.every(Boolean)), 'idioms');
  assert.ok(json('common-mistakes').every((r) => r.length === 4 && r.every(Boolean)), 'common-mistakes');
  for (const name of ['phrasal-verbs']) assert.ok(json(name).every((r) => r.length === 3), name);
  unique(json('sentences').map((s) => s.id), 'sentence id');
  for (const p of json('reading')) p.questions.forEach((r) => goodRow(r, p.id));
});

test('quiz session scores answers once', () => {
  const rows = json('quiz')[0].questions.map(fromRow);
  const session = createSession(rows, 5);
  assert.equal(session.questions.length, 5);
  do {
    const q = current(session);
    assert.ok(submit(session, q.correct));
    submit(session, 'changed my mind');
  } while (next(session));
  assert.equal(score(session), 5);
});

test('sentence comparison ignores case and punctuation', () => {
  assert.ok(sameSentence(['where', 'Do', 'you', 'live'], 'Where do you live?'));
  assert.ok(!sameSentence(['you', 'live'], 'live you'));
});

test('corrupted stored data is repaired, not trusted', () => {
  for (const bad of [undefined, null, 5, 'x', []]) assert.deepEqual(sanitize(bad), defaults());
  const state = sanitize({ prefs: { theme: 'pink', goal: -2, level: 'advanced' }, learned: ['a', 'a', 3], attempts: [{ category: 'x', score: 9, total: 5 }, null], days: { '2026-01-01': 'no' }, lessons: [] });
  assert.equal(state.prefs.theme, null);
  assert.equal(state.prefs.goal, 3);
  assert.equal(state.prefs.level, 'advanced');
  assert.deepEqual(state.learned, ['a']);
  assert.deepEqual(state.attempts, []);
  assert.deepEqual(state.days, {});
});

test('streak and quiz statistics', () => {
  const today = new Date(2026, 2, 2);
  const days = { '2026-03-01': 1, '2026-02-28': 2 };
  assert.equal(streak(days, today), 2);
  const state = defaults();
  log(state, 'quiz', 'x', today);
  assert.equal(state.days[dayKey(today)], 1);
  assert.equal(streak({ ...days, ...state.days }, today), 3);
  assert.equal(streak({ '2026-02-01': 1 }, today), 0);
  assert.deepEqual(quizStats([{ score: 5, total: 5 }, { score: 0, total: 5 }]).average, 50);
});

test('every page module and referenced file exists', () => {
  const file = (path) => assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), path);
  PAGES.forEach((p) => file(`pages/${p.id}/${p.id}.js`));
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url)));
  file(manifest.background.service_worker);
  file(manifest.action.default_popup);
  Object.values(manifest.icons).forEach(file);
  assert.equal(parseHash('#/grammar/nouns').detail, 'nouns');
  assert.equal(parseHash('#/nope').page, 'home');
});

test('feed hosts are covered by host permissions, and no more', () => {
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url)));
  const hosts = new Set(json('rss-sources').map((s) => `${new URL(s.url).origin}/*`));
  assert.deepEqual([...hosts].sort(), [...manifest.host_permissions].sort());
  assert.deepEqual(manifest.permissions, ['storage']);
});

test('no page injects HTML', () => {
  for (const dir of ['scripts', 'popup', 'dashboard', ...readdirSync(new URL('../pages', import.meta.url)).map((d) => `pages/${d}`)]) {
    for (const name of readdirSync(new URL(`../${dir}`, import.meta.url)).filter((n) => n.endsWith('.js'))) {
      assert.doesNotMatch(readFileSync(new URL(`../${dir}/${name}`, import.meta.url), 'utf8'), /innerHTML|insertAdjacentHTML|document\.write|\beval\(/, `${dir}/${name}`);
    }
  }
});

test('downloaded mistakes are validated and merged', () => {
  const bundled = json('common-mistakes');
  assert.equal(validRows(bundled).length, bundled.length);
  assert.deepEqual(validRows({}), []);
  assert.deepEqual(validRows([['a', 'b', 'c'], ['a', 'b', 'c', 4], null, ['a', 'b', 'c', '']]), []);
  const merged = mergeRows([['He go.', 'He goes.', 'old', 'x']], [['he go.', 'He goes.', 'new', 'x'], ['I is.', 'I am.', 'why', 'x']]);
  assert.deepEqual(merged.map((r) => r[2]), ['new', 'why']);
});
