import assert from 'node:assert/strict';
import test from 'node:test';

// src/taskFilter.ts only has type-level imports, so Node can import it directly
// when type stripping is available (>=22.18); older runtimes skip.
const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';
const today = '2026-12-10';

const task = (id, overrides = {}) => ({
  id,
  title: `Task ${id}`,
  details: '',
  status: 'today',
  priority: 'medium',
  dueDate: null,
  completedDate: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

const tasks = [
  task(1, {title: 'مراجعة خطة الأسبوع', details: 'قراءة الملاحظات القديمة', priority: 'high'}),
  task(2, {title: 'Renew passport', details: 'Bring the old one', priority: 'low', dueDate: '2026-12-08'}),
  task(3, {title: 'Préparer la réunion', priority: 'high', dueDate: today}),
  task(4, {title: 'Archive old notes', status: 'upcoming', dueDate: '2026-12-20'}),
  task(5, {title: 'Finished item', status: 'done', dueDate: '2026-12-01', completedDate: '2026-12-01'}),
  task(6, {title: 'مُراجعة نهائية', details: 'تدقيق', dueDate: '2026-12-09'}),
];

test('normalize ignores case, Arabic marks and extra spaces', {skip}, async () => {
  const {normalize} = await import('../src/taskFilter.ts');
  assert.equal(normalize('  Mürâger  ', 'fr'), 'mürâger');
  assert.equal(normalize('ReNew  Passport', 'en'), 'renew  passport');
  assert.equal(normalize('مُراجعة', 'ar'), 'مراجعة');
  assert.equal(normalize('مـراجـعة', 'ar'), 'مراجعة');
  assert.equal(normalize('', 'ar'), '');
});

test('the query searches the title and the details', {skip}, async () => {
  const {matchesQuery, normalize} = await import('../src/taskFilter.ts');
  const target = normalize('passport', 'en');
  assert.equal(matchesQuery(tasks[1], target, 'en'), true, 'title match');
  assert.equal(matchesQuery(tasks[1], normalize('old one', 'en'), 'en'), true, 'details match');
  assert.equal(matchesQuery(tasks[1], normalize('renew', 'en'), 'en'), true, 'case insensitive');
  assert.equal(matchesQuery(tasks[1], normalize('meeting', 'en'), 'en'), false);
  assert.equal(matchesQuery(tasks[1], '', 'en'), true, 'empty query keeps everything');
  assert.equal(matchesQuery(tasks[0], normalize('مراجعة', 'ar'), 'ar'), true, 'Arabic without marks matches');
  assert.equal(matchesQuery(tasks[5], normalize('مراجعة نهائية', 'ar'), 'ar'), true);
});

test('overdue means open and already past its due date', {skip}, async () => {
  const {isOverdue, isDueToday} = await import('../src/taskFilter.ts');
  assert.equal(isOverdue(task(1, {dueDate: '2026-12-08'}), today), true);
  assert.equal(isOverdue(task(2, {dueDate: today}), today), false, 'today is not overdue');
  assert.equal(isOverdue(task(3, {dueDate: '2026-12-20'}), today), false);
  assert.equal(isOverdue(task(4, {dueDate: null}), today), false, 'no due date');
  assert.equal(isOverdue(task(5, {dueDate: '2026-12-01', status: 'done'}), today), false, 'done is never overdue');

  assert.equal(isDueToday(task(6, {dueDate: today}), today), true);
  assert.equal(isDueToday(task(6, {dueDate: '2026-12-11'}), today), false);
  assert.equal(isDueToday(task(6, {dueDate: null}), today), false);
});

test('quick filters keep only what they promise', {skip}, async () => {
  const {matchesQuick} = await import('../src/taskFilter.ts');
  assert.equal(matchesQuick(tasks[0], 'all', today), true);
  assert.equal(matchesQuick(tasks[0], 'high', today), true);
  assert.equal(matchesQuick(tasks[1], 'high', today), false);
  assert.equal(matchesQuick(tasks[1], 'overdue', today), true);
  assert.equal(matchesQuick(tasks[2], 'overdue', today), false);
  assert.equal(matchesQuick(tasks[2], 'today', today), true);
  assert.equal(matchesQuick(tasks[3], 'today', today), false);
});

test('filterTasks combines the tab, the quick filter and the search text', {skip}, async () => {
  const {filterTasks} = await import('../src/taskFilter.ts');
  const ids = (list) => list.map(({id}) => id).sort((a, b) => a - b);

  assert.deepEqual(ids(filterTasks(tasks, {status: 'today', today, locale: 'ar'})), [1, 2, 3, 6]);
  assert.deepEqual(ids(filterTasks(tasks, {status: 'today', today, locale: 'ar', quick: 'high'})), [1, 3]);
  assert.deepEqual(ids(filterTasks(tasks, {status: 'today', today, locale: 'ar', quick: 'overdue'})), [2, 6]);
  assert.deepEqual(ids(filterTasks(tasks, {status: 'today', today, locale: 'ar', quick: 'today'})), [3]);
  assert.deepEqual(ids(filterTasks(tasks, {status: 'upcoming', today, locale: 'en'})), [4]);
  assert.deepEqual(ids(filterTasks(tasks, {status: 'done', today, locale: 'en'})), [5]);

  // A filter that cannot match the tab returns an empty list instead of everything.
  assert.deepEqual(filterTasks(tasks, {status: 'done', today, locale: 'en', quick: 'overdue'}), []);

  assert.deepEqual(ids(filterTasks(tasks, {status: 'today', today, locale: 'en', query: '  passport  '})), [2]);
  assert.deepEqual(ids(filterTasks(tasks, {status: 'today', today, locale: 'fr', query: 'RÉUNION'})), [3]);
  assert.deepEqual(filterTasks(tasks, {status: 'today', today, locale: 'ar', query: 'xyz'}), []);
  assert.deepEqual(ids(filterTasks(tasks, {status: 'today', today, locale: 'ar', query: '   '})), [1, 2, 3, 6]);
  assert.deepEqual(ids(filterTasks(tasks, {status: 'today', today, locale: 'ar', query: 'ne', quick: 'overdue'})), [2]);
  assert.deepEqual(ids(filterTasks(tasks, {status: 'today', today, locale: 'ar', query: 'نهائية', quick: 'overdue'})), [6]);
});

test('filterTasks does not mutate the input or its order', {skip}, async () => {
  const {filterTasks} = await import('../src/taskFilter.ts');
  const snapshot = tasks.map(({id}) => id);
  filterTasks(tasks, {status: 'today', today, locale: 'ar'});
  assert.deepEqual(tasks.map(({id}) => id), snapshot);
});

test('hasActiveFilters only reports real filters', {skip}, async () => {
  const {hasActiveFilters} = await import('../src/taskFilter.ts');
  assert.equal(hasActiveFilters({}), false);
  assert.equal(hasActiveFilters({query: ''}), false);
  assert.equal(hasActiveFilters({query: '   '}), false);
  assert.equal(hasActiveFilters({quick: 'all'}), false);
  assert.equal(hasActiveFilters({query: 'note'}), true);
  assert.equal(hasActiveFilters({quick: 'high'}), true);
});

test('every quick filter has a label in the three languages', {skip}, async () => {
  const {quickFilterKeys, quickFilters} = await import('../src/taskFilter.ts');
  const {dictionaries, translate} = await import('../src/i18n/index.ts');

  assert.deepEqual([...quickFilters], ['all', 'high', 'overdue', 'today']);
  for (const filter of quickFilters) {
    const key = quickFilterKeys[filter];
    assert.ok(key in dictionaries.ar, `${key} missing from ar`);
    for (const locale of ['ar', 'en', 'fr']) {
      const label = translate(locale, key);
      assert.ok(label.trim().length > 0, `${locale}:${key} is empty`);
      assert.notEqual(label, key, `${locale}:${key} was not translated`);
    }
  }
});
