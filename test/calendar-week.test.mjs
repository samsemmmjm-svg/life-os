import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';
const today = '2026-12-10'; // a Thursday

test('moving the week start keeps the goals of the current week', {skip}, async () => {
  const {rekeyPlan} = await import('../src/plan.ts');
  const thisWeek = {week: '2026-12-07', goals: ['هدف']};

  assert.deepEqual(rekeyPlan(thisWeek, today, 'sun'), {week: '2026-12-06', goals: ['هدف']}, 're-keyed, not lost');
  assert.deepEqual(rekeyPlan(thisWeek, today, 'mon'), thisWeek, 'already correct');
  assert.deepEqual(rekeyPlan({week: '2026-12-14', goals: ['التالي']}, today, 'sun'), {week: '2026-12-14', goals: ['التالي']}, 'another week is left alone');
  assert.deepEqual(rekeyPlan({week: '2026-11-02', goals: ['قديم']}, today, 'sun'), {week: '2026-11-02', goals: ['قديم']});
  assert.equal(rekeyPlan(null, today, 'sun'), null);
  assert.equal(rekeyPlan({week: '2026-12-07', goals: []}, today, 'sun'), null, 'no goals means nothing to keep');
});

test('the dashboard week follows the calendar and marks the future', {skip}, async () => {
  const {weekStats} = await import('../src/stats.ts');
  const sessions = [
    {id: '1', kind: 'focus', minutes: 50, date: '2026-12-06', endedAt: '2026-12-06T09:00:00', label: '', taskId: null},
    {id: '2', kind: 'focus', minutes: 50, date: '2026-12-08', endedAt: '2026-12-08T09:00:00', label: '', taskId: null},
    {id: '3', kind: 'focus', minutes: 30, date: '2026-12-04', endedAt: '2026-12-04T09:00:00', label: '', taskId: null},
  ];
  const calendar = weekStats(sessions, [], today, 'ar', '2026-12-06');
  assert.equal(calendar.start, '2026-12-06');
  assert.equal(calendar.days.length, 7);
  assert.deepEqual(calendar.days.map((day) => day.date), ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']);
  assert.equal(calendar.focusMinutes, 100, 'Friday is outside the calendar week');
  assert.equal(calendar.averageMinutes, 20, 'divided by the five days that happened, not seven');

  const rolling = weekStats(sessions, [], today, 'ar');
  assert.equal(rolling.start, '2026-12-04');
  assert.equal(rolling.focusMinutes, 130);
  assert.equal(rolling.averageMinutes, 19, 'the rolling window keeps dividing by seven');
});

test('the focus history filter matches titles, days and minutes', {skip}, async () => {
  const {filterSessions} = await import('../src/search.ts');
  const sessions = [
    {id: 'a', date: '2026-12-09', minutes: 25, label: 'قراءة التقرير'},
    {id: 'b', date: '2026-12-10', minutes: 50, label: 'مراجعة الميزانية'},
  ];
  const text = (session) => session.label;
  assert.deepEqual(filterSessions(sessions, '', 'ar', text).map((s) => s.id), ['a', 'b'], 'an empty query keeps everything');
  assert.deepEqual(filterSessions(sessions, 'ميزانية', 'ar', text).map((s) => s.id), ['b']);
  assert.deepEqual(filterSessions(sessions, '2026-12-09', 'ar', text).map((s) => s.id), ['a']);
  assert.deepEqual(filterSessions(sessions, '50', 'ar', text).map((s) => s.id), ['b']);
  assert.deepEqual(filterSessions(sessions, 'zzz', 'ar', text), []);
  assert.equal(filterSessions(sessions, 'zzz', 'ar').length, 0, 'without a text resolver it still filters');
});
