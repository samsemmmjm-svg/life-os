import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';

const memory = () => {
  const rows = new Map();
  return {rows, getItem: (key) => rows.get(key) ?? null, setItem: (key, value) => rows.set(key, value)};
};

test('the week start setting picks Sunday or Monday and survives storage damage', {skip}, async () => {
  const {readWeekStart, writeWeekStart, isWeekStart, weekStartKey, defaultWeekStart} = await import('../src/weekStart.ts');
  assert.equal(defaultWeekStart, 'mon');
  assert.equal(isWeekStart('sun'), true);
  assert.equal(isWeekStart('tue'), false);

  const storage = memory();
  assert.equal(readWeekStart(storage), 'mon', 'defaults to Monday');
  writeWeekStart('sun', storage);
  assert.equal(storage.getItem(weekStartKey), 'sun');
  assert.equal(readWeekStart(storage), 'sun');
  storage.setItem(weekStartKey, 'friday');
  assert.equal(readWeekStart(storage), 'mon', 'junk falls back to Monday');
  assert.equal(readWeekStart(null), 'mon');
  assert.equal(writeWeekStart('sun', null), 'sun');
});

test('week windows follow the chosen start and never count the future', {skip}, async () => {
  const {weekStartOf, weekWindow, previousWeekWindow, windowDays} = await import('../src/weekStart.ts');
  // 2026-12-10 is a Thursday
  assert.equal(weekStartOf('2026-12-10', 'mon'), '2026-12-07');
  assert.equal(weekStartOf('2026-12-10', 'sun'), '2026-12-06');
  assert.equal(weekStartOf('2026-12-06', 'sun'), '2026-12-06', 'the first day belongs to its own week');
  assert.equal(weekStartOf('2026-12-07', 'mon'), '2026-12-07');

  assert.deepEqual(weekWindow('2026-12-10', 'sun'), {start: '2026-12-06', end: '2026-12-10'});
  assert.deepEqual(previousWeekWindow('2026-12-10', 'sun'), {start: '2026-11-29', end: '2026-12-05'});
  assert.deepEqual(previousWeekWindow('2026-12-10', 'mon'), {start: '2026-11-30', end: '2026-12-06'});
  assert.equal(windowDays({start: '2026-12-06', end: '2026-12-10'}), 5, 'Sunday to Thursday is five days');
  assert.equal(windowDays({start: '2026-12-06', end: '2026-12-12'}), 7);
});

test('the weekly plan keys follow the week start', {skip}, async () => {
  const {weekStart, planForWeek} = await import('../src/plan.ts');
  assert.equal(weekStart('2026-12-10'), '2026-12-07', 'Monday by default');
  assert.equal(weekStart('2026-12-10', 'sun'), '2026-12-06');
  const plan = {week: '2026-12-06', goals: ['خطة']};
  assert.deepEqual(planForWeek(plan, '2026-12-10', 'sun'), ['خطة']);
  assert.deepEqual(planForWeek(plan, '2026-12-10', 'mon'), [], 'another start means another week');
});

test('a calendar review window ignores days before its start', {skip}, async () => {
  const {weeklySummary} = await import('../src/weeklyReview.ts');
  const data = {
    sessions: [
      {kind: 'focus', date: '2026-12-05', minutes: 30},
      {kind: 'focus', date: '2026-12-07', minutes: 25},
      {kind: 'focus', date: '2026-12-10', minutes: 50},
    ],
    tasks: [
      {status: 'done', completedDate: '2026-12-06'},
      {status: 'done', completedDate: '2026-12-09'},
    ],
    habits: [{days: [{date: '2026-12-06', done: true}, {date: '2026-12-08', done: true}]}],
  };
  const calendar = weeklySummary(data, '2026-12-10', '2026-12-07');
  assert.deepEqual({start: calendar.start, end: calendar.end}, {start: '2026-12-07', end: '2026-12-10'});
  assert.equal(calendar.focusMinutes, 75, 'Friday and Sunday outside the window');
  assert.equal(calendar.focusSessions, 2);
  assert.equal(calendar.tasksDone, 1);
  assert.equal(calendar.habitsLogged, 1);

  const rolling = weeklySummary(data, '2026-12-10');
  assert.equal(rolling.start, '2026-12-04', 'without a start it stays the rolling seven days');
  assert.equal(rolling.focusMinutes, 105);
});

test('search reaches sessions without breaking the older shape', {skip}, async () => {
  const {searchAll, searchHash} = await import('../src/search.ts');
  const sessions = [
    {id: 's1', kind: 'focus', minutes: 25, date: '2026-12-09', endedAt: '2026-12-09T10:00:00.000Z', label: 'قراءة التقرير', taskId: null},
    {id: 's2', kind: 'focus', minutes: 50, date: '2026-12-10', endedAt: '2026-12-10T11:00:00.000Z', label: 'مراجعة التقرير', taskId: null},
  ];
  const hits = searchAll({tasks: [], notes: [], habits: [], sessions}, 'قراءة', 'ar');
  assert.deepEqual(hits.map((hit) => hit.kind), ['session']);
  assert.equal(hits[0].hash, searchHash.session);
  assert.equal(hits[0].hash, '#focus');
  assert.deepEqual(searchAll({tasks: [], notes: [], habits: []}, 'قراءة', 'ar'), [], 'the old shape still works');
});

test('the sync timestamp is readable, guarded and writable', {skip}, async () => {
  const {readLastSync, writeLastSync, syncKey} = await import('../src/sync.ts');
  const storage = memory();
  assert.equal(readLastSync(storage), null);
  assert.equal(writeLastSync(1234, storage), 1234);
  assert.equal(storage.getItem(syncKey), '1234');
  assert.equal(readLastSync(storage), 1234);
  storage.setItem(syncKey, 'yesterday');
  assert.equal(readLastSync(storage), null);
  assert.equal(readLastSync(null), null);
  assert.equal(writeLastSync(9, null), 9);
});
