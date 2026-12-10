import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';
const today = '2026-12-10';
const now = new Date('2026-12-10T09:30:00.000Z');

const task = (over = {}) => ({id: 1, status: 'today', completedDate: null, updatedAt: '2026-12-01T00:00:00.000Z', ...over});
const note = (over = {}) => ({id: 2, title: 'Old', body: 'Text', tags: ['a'], updatedAt: '2026-12-01T00:00:00.000Z', ...over});
const habit = (over = {}) => ({
  id: 3,
  doneToday: false,
  streak: 0,
  days: [{date: '2026-12-08', done: true}, {date: '2026-12-09', done: true}, {date: '2026-12-10', done: false}],
  ...over,
});

test('an offline task edit mirrors the server completion rules', {skip}, async () => {
  const {editedTask, toggledTask} = await import('../src/offlineEdits.ts');
  const done = editedTask(task(), {status: 'done', dueDate: today}, today, now);
  assert.equal(done.status, 'done');
  assert.equal(done.completedDate, today);
  assert.equal(done.updatedAt, now.toISOString());

  const reopened = editedTask(task({status: 'done', completedDate: today}), {status: 'today', dueDate: null}, today, now);
  assert.equal(reopened.completedDate, null);

  const toggled = toggledTask(task(), 'done', today, now);
  assert.equal(toggled.status, 'done');
  assert.equal(toggled.completedDate, today);
  assert.equal(toggledTask(toggled, 'upcoming', today, now).completedDate, null);
});

test('an offline note edit keeps the row identity and stamps the time', {skip}, async () => {
  const {editedNote} = await import('../src/offlineEdits.ts');
  const edited = editedNote(note(), {title: 'New', body: 'Better', tags: ['b', 'c']}, now);
  assert.deepEqual(edited, {id: 2, title: 'New', body: 'Better', tags: ['b', 'c'], updatedAt: now.toISOString()});
});

test('a habit tick recomputes the streak the same way the server does', {skip}, async () => {
  const {habitStreak, trackedHabit} = await import('../src/offlineEdits.ts');
  const days = habit().days;
  assert.equal(habitStreak(days, today), 2, 'today is not done yet, so the run ends yesterday');
  assert.equal(habitStreak([...days.filter((day) => day.date !== '2026-12-09'), {date: '2026-12-10', done: true}], today), 1);
  assert.equal(habitStreak([], today), 0);

  const ticked = trackedHabit(habit(), today, true, today);
  assert.equal(ticked.doneToday, true);
  assert.equal(ticked.streak, 3);
  assert.deepEqual(ticked.days.at(-1), {date: today, done: true});

  const unticked = trackedHabit(ticked, today, false, today);
  assert.equal(unticked.doneToday, false);
  assert.equal(unticked.streak, 2, 'the previous run survives');

  // ticking a past day never fakes "done today"
  const past = trackedHabit(habit(), '2026-12-07', true, today);
  assert.equal(past.doneToday, false);
  assert.equal(past.days.length, 4, 'a missing day is appended in order');
  assert.deepEqual(past.days.map((day) => day.date), ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']);
});
