import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';
const end = '2026-12-10';
const start = '2026-12-04';

const task = (id, status = 'done', completedDate = null) => ({id, status, completedDate});
const session = (id, date, minutes, kind = 'focus') => ({id: String(id), date, minutes, kind, endedAt: '', label: '', taskId: null});
const habit = (id, days) => ({id, name: `h${id}`, description: '', days: days.map(([date, done]) => ({date, done}))});

test('the weekly window is the seven days ending on the review date', {skip}, async () => {
  const {weeklySummary, inRange, reviewDays} = await import('../src/weeklyReview.ts');
  assert.equal(reviewDays, 7);
  const summary = weeklySummary({sessions: [], tasks: [], habits: []}, end);
  assert.equal(summary.start, start);
  assert.equal(summary.end, end);
  assert.equal(inRange(start, start, end), true);
  assert.equal(inRange(end, start, end), true);
  assert.equal(inRange('2026-12-03', start, end), false, 'the day before the window is excluded');
  assert.equal(inRange('2026-12-11', start, end), false, 'tomorrow is excluded');
});

test('completed tasks are counted inside the window and open tasks always', {skip}, async () => {
  const {weeklySummary} = await import('../src/weeklyReview.ts');
  const tasks = [
    task(1, 'done', start),
    task(2, 'done', end),
    task(3, 'done', '2026-12-03'),
    task(4, 'done', null),
    task(5, 'today'),
    task(6, 'upcoming'),
  ];
  const summary = weeklySummary({sessions: [], tasks, habits: []}, end);
  assert.equal(summary.tasksDone, 2, 'only completions inside the window');
  assert.equal(summary.tasksOpen, 2, 'today + upcoming stay open');
});

test('focus minutes and sessions are summed inside the window only', {skip}, async () => {
  const {weeklySummary} = await import('../src/weeklyReview.ts');
  const sessions = [
    session(1, start, 25),
    session(2, end, 50),
    session(3, '2026-12-03', 90),
    session(4, end, 5, 'break'),
  ];
  const summary = weeklySummary({sessions, tasks: [], habits: []}, end);
  assert.equal(summary.focusMinutes, 75);
  assert.equal(summary.focusSessions, 2, 'breaks are not focus sessions');
});

test('habit check-ins inside the window are added up across habits', {skip}, async () => {
  const {weeklySummary} = await import('../src/weeklyReview.ts');
  const habits = [
    habit(1, [[start, true], [end, true], ['2026-12-03', true]]),
    habit(2, [[end, false], ['2026-12-05', true]]),
  ];
  const summary = weeklySummary({sessions: [], tasks: [], habits}, end);
  assert.equal(summary.habitsLogged, 3);
  assert.equal(summary.habitsTotal, 2);
});

test('a review is saved as a regular note with the week numbers attached', {skip}, async () => {
  const {reviewNote, noteBodyLimit, noteTitleLimit} = await import('../src/weeklyReview.ts');
  assert.equal(noteBodyLimit, 12000);
  assert.equal(noteTitleLimit, 120);

  const summary = 'Week summary: 4 tasks done, 2 open.';
  assert.deepEqual(reviewNote({title: 'Weekly review · a – b', text: '  Shipped the dashboard.  ', summary}), {
    title: 'Weekly review · a – b',
    body: `Shipped the dashboard.\n\n${summary}`,
    tags: [],
  });

  assert.equal(reviewNote({title: 'T', text: '   ', summary}).body, summary, 'empty text keeps the summary alone');
  assert.deepEqual(reviewNote({title: 'T', text: 'x', summary: 's', tags: ['review']}).tags, ['review']);
  assert.equal(reviewNote({title: 'a'.repeat(200), text: 'x', summary: 's'}).title.length, noteTitleLimit);
  assert.equal(reviewNote({title: 'T', text: 'a'.repeat(noteBodyLimit), summary: 's'}).body.length, noteBodyLimit);
});
