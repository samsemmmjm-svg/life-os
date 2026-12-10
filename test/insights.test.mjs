import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';
const end = '2026-12-10';

const session = (id, date, minutes, endedAt, kind = 'focus') => ({id, kind, minutes, date, endedAt});
const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString();
const task = (id, completedDate, status = 'done') => ({id, status, completedDate});

test('weekly totals count only focus sessions and completed tasks in range', {skip}, async () => {
  const {totalsBetween, weekWindows} = await import('../src/insights.ts');
  const windows = weekWindows(end);
  assert.deepEqual(windows.current, {start: '2026-12-04', end});
  assert.deepEqual(windows.previous, {start: '2026-11-27', end: '2026-12-03'});

  const sessions = [
    session('1', '2026-12-04', 25, at(4, 9)),
    session('2', '2026-12-10', 50, at(10, 9)),
    session('3', '2026-12-03', 90, at(3, 9)),
    session('4', '2026-12-09', 10, at(9, 12), 'break'),
  ];
  const tasks = [task(1, '2026-12-04'), task(2, '2026-12-10'), task(3, '2026-12-03'), task(4, null, 'today')];
  const current = totalsBetween(sessions, tasks, windows.current.start, windows.current.end);
  assert.deepEqual(current, {minutes: 75, sessions: 2, tasksDone: 2});
  const previous = totalsBetween(sessions, tasks, windows.previous.start, windows.previous.end);
  assert.deepEqual(previous, {minutes: 90, sessions: 1, tasksDone: 1});
});

test('deltas report percentages only when there is a base to compare', {skip}, async () => {
  const {delta} = await import('../src/insights.ts');
  assert.deepEqual(delta(120, 100), {change: 20, pct: 20});
  assert.deepEqual(delta(50, 100), {change: -50, pct: -50});
  assert.deepEqual(delta(0, 0), {change: 0, pct: 0});
  assert.deepEqual(delta(30, 0), {change: 30, pct: null}, 'no previous data means no percentage');
});

test('goal progress clamps at 100 and reports what is left', {skip}, async () => {
  const {progress, clampGoals, defaultGoals} = await import('../src/insights.ts');
  assert.deepEqual(progress(150, 300), {value: 150, goal: 300, pct: 50, remaining: 150});
  assert.deepEqual(progress(420, 300), {value: 420, goal: 300, pct: 100, remaining: 0});
  assert.deepEqual(progress(10, 0), {value: 10, goal: 0, pct: 0, remaining: 0});

  assert.deepEqual(clampGoals(null), defaultGoals);
  assert.deepEqual(clampGoals({minutes: -5, tasks: 3.7}), {minutes: 0, tasks: 4});
  assert.deepEqual(clampGoals({minutes: 'abc', tasks: 2}), {minutes: defaultGoals.minutes, tasks: 2});
});

test('goals survive storage and fall back safely', {skip}, async () => {
  const {readGoals, writeGoals, goalsKey, defaultGoals} = await import('../src/insights.ts');
  const storage = {map: new Map(), getItem(key) {return this.map.get(key) ?? null;}, setItem(key, value) {this.map.set(key, value);}};
  assert.equal(goalsKey, 'masar.goals.v1');
  assert.deepEqual(readGoals(storage), defaultGoals);
  assert.deepEqual(readGoals(null), defaultGoals);

  writeGoals({minutes: 240, tasks: 12}, storage);
  assert.deepEqual(readGoals(storage), {minutes: 240, tasks: 12});
  storage.setItem(goalsKey, 'nope');
  assert.deepEqual(readGoals(storage), defaultGoals);
  storage.setItem(goalsKey, '{"minutes":400}');
  assert.deepEqual(readGoals(storage), {minutes: 400, tasks: defaultGoals.tasks});
});

test('the best hour and weekday come from when a session started', {skip}, async () => {
  const {bestHour, bestWeekday} = await import('../src/insights.ts');
  assert.deepEqual(bestHour([]), {hour: null, minutes: 0});
  const sessions = [
    session('1', '2026-12-08', 25, at(8, 9, 30)),
    session('2', '2026-12-09', 25, at(9, 9, 50)),
    session('3', '2026-12-10', 25, at(10, 10, 30)),
    session('4', '2026-12-10', 25, at(10, 15, 10)),
  ];
  assert.deepEqual(bestHour(sessions), {hour: 9, minutes: 50}, 'two morning sessions beat the afternoon');
  assert.deepEqual(bestWeekday(sessions), {weekday: 4, minutes: 50}, '2026-12-10 is a Thursday');
});

test('the heatmap covers every day once, oldest first', {skip}, async () => {
  const {heatmap, heatLevel} = await import('../src/insights.ts');
  const days = heatmap([session('1', '2026-12-10', 40, at(10, 9)), session('2', '2026-09-01', 50, at(1, 9))], end, 14);
  assert.equal(days.length, 14);
  assert.equal(days.at(-1).date, end);
  assert.equal(days.at(-1).minutes, 40);
  assert.equal(days.reduce((sum, day) => sum + day.minutes, 0), 40, 'days outside the window are ignored');
  assert.deepEqual(days.map((day) => day.date).sort(), days.map((day) => day.date), 'dates stay sorted');

  assert.equal(heatLevel(0, 100), 0);
  assert.equal(heatLevel(10, 100), 1);
  assert.equal(heatLevel(30, 100), 2);
  assert.equal(heatLevel(60, 100), 3);
  assert.equal(heatLevel(90, 100), 4);
  assert.equal(heatLevel(10, 0), 0, 'an empty window has no levels');
});

test('tags and monthly note counts summarise the notes', {skip}, async () => {
  const {topTags, notesByMonth} = await import('../src/insights.ts');
  const tags = topTags([{tags: ['عمل', 'فكرة']}, {tags: ['عمل']}, {tags: ['  ', 'عمل']}, {tags: ['بيت']}], 2);
  assert.deepEqual(tags, [{tag: 'عمل', count: 3}, {tag: 'بيت', count: 1}], 'counted once per note, blanks ignored');

  const months = notesByMonth([
    {createdAt: '2026-12-01T08:00:00.000Z'},
    {createdAt: '2026-12-09T08:00:00.000Z'},
    {createdAt: '2026-10-09T08:00:00.000Z'},
    {createdAt: '2026-01-09T08:00:00.000Z'},
  ], end, 3);
  assert.deepEqual(months.map((entry) => entry.month), ['2026-10', '2026-11', '2026-12']);
  assert.deepEqual(months.map((entry) => entry.count), [1, 0, 2]);
});

test('the projection turns the recent pace into days left', {skip}, async () => {
  const {projection} = await import('../src/insights.ts');
  assert.deepEqual(projection(210, 300), {perDay: 30, daysLeft: 3});
  assert.deepEqual(projection(0, 300), {perDay: 0, daysLeft: null});
  assert.deepEqual(projection(300, 300), {perDay: 42.857142857142854, daysLeft: 0});
  assert.deepEqual(projection(100, 0), {perDay: 14.285714285714286, daysLeft: 0});
});

test('range windows compare two equal periods, not overlapping', {skip}, async () => {
  const {rangeWindows, averagePerDay} = await import('../src/insights.ts');
  assert.deepEqual(rangeWindows(end, 30), {
    current: {start: '2026-11-11', end},
    previous: {start: '2026-10-12', end: '2026-11-10'},
  });
  assert.deepEqual(rangeWindows(end, 7).previous, {start: '2026-11-27', end: '2026-12-03'});
  assert.equal(averagePerDay(210, 7), 30);
  assert.equal(averagePerDay(10, 0), 0);
});

test('streaks count the run ending today and the best run in the window', {skip}, async () => {
  const {streaks} = await import('../src/insights.ts');
  const day = (date, minutes) => ({date, minutes});
  assert.deepEqual(streaks([day('a', 10), day('b', 0), day('c', 5), day('d', 5)]), {current: 2, longest: 2});
  assert.deepEqual(streaks([day('a', 5), day('b', 5), day('c', 5), day('d', 0)]), {current: 0, longest: 3});
  assert.deepEqual(streaks([day('a', 0), day('b', 0)]), {current: 0, longest: 0});
  assert.deepEqual(streaks([]), {current: 0, longest: 0});
});

test('best days ignore breaks and break ties by recency', {skip}, async () => {
  const {bestDays} = await import('../src/insights.ts');
  const list = bestDays([
    session('1', '2026-12-01', 20, at(1, 9)),
    session('2', '2026-12-02', 50, at(2, 9)),
    session('3', '2026-12-02', 10, at(2, 15)),
    session('4', '2026-12-03', 20, at(3, 9)),
    session('5', '2026-12-04', 99, at(4, 9), 'break'),
  ], 3);
  assert.deepEqual(list, [
    {date: '2026-12-02', minutes: 60},
    {date: '2026-12-03', minutes: 20},
    {date: '2026-12-01', minutes: 20},
  ]);
  assert.deepEqual(bestDays([], 5), []);
});

test('the CSV export is quoted, escaped and Excel-friendly', {skip}, async () => {
  const {statsCsv} = await import('../src/insights.ts');
  const csv = statsCsv({
    sessions: [session('1', '2026-12-09', 25, at(9, 9))],
    tasks: [{title: 'خطة, "سريعة"', status: 'done', dueDate: null, completedDate: '2026-12-09'}],
    notes: [{title: 'ملاحظة', tags: ['عمل', 'بيت'], createdAt: '2026-12-09T10:00:00.000Z'}],
  });
  const lines = csv.split('\r\n');
  assert.equal(lines[0], '\uFEFFtype,date,title,detail,minutes');
  assert.equal(lines[1], 'session,2026-12-09,,focus,25');
  assert.equal(lines[2], 'task,2026-12-09,"خطة, ""سريعة""",done,');
  assert.equal(lines[3], 'note,2026-12-09,ملاحظة,عمل بيت,');
  assert.equal(lines.at(-1), '', 'ends with a newline');
});
