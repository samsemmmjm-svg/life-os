import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';

const task = (id, title, extra = {}) => ({
  id, title, details: '', status: 'today', priority: 'medium', dueDate: null,
  createdAt: '2026-12-01T08:00:00.000Z', updatedAt: '2026-12-01T08:00:00.000Z', completedDate: null, ...extra,
});
const note = (id, title, body = '', extra = {}) => ({
  id, title, body, tags: [], createdAt: '2026-12-01T08:00:00.000Z', updatedAt: '2026-12-01T08:00:00.000Z', ...extra,
});
const habit = (id, name) => ({
  id, name, description: '', createdAt: '2026-12-01T08:00:00.000Z', updatedAt: '2026-12-01T08:00:00.000Z', doneToday: false, streak: 0, days: [],
});
const session = (id, endedAt) => ({id, kind: 'focus', minutes: 25, date: '2026-12-10', endedAt, label: '', taskId: null});

test('the global search covers tasks, notes and habits and ranks newest first', {skip}, async () => {
  const {searchAll, excerpt} = await import('../src/search.ts');
  const data = {
    tasks: [task(1, 'مراجعة التقرير', {updatedAt: '2026-12-01T08:00:00.000Z'}), task(2, 'مراجعة الميزانية', {updatedAt: '2026-12-05T08:00:00.000Z'})],
    notes: [note(9, 'ملاحظة', 'خطة المراجعة الأسبوعية')],
    habits: [habit(4, 'مراجعة يومية')],
  };
  const hits = searchAll(data, 'مراجعة', 'ar');
  assert.deepEqual(hits.map((hit) => hit.kind), ['task', 'task', 'note', 'habit']);
  assert.deepEqual(hits.filter((hit) => hit.kind === 'task').map((hit) => hit.id), [2, 1], 'newest first');
  assert.deepEqual(hits.map((hit) => hit.hash), ['#tasks', '#tasks', '#notes', '#habits']);

  assert.deepEqual(searchAll(data, '   ', 'ar'), [], 'a blank query finds nothing');
  assert.deepEqual(searchAll({tasks: [], notes: [], habits: []}, 'x', 'en'), []);

  assert.equal(excerpt({kind: 'note', id: 1, title: 't', detail: 'a'.repeat(120), hash: '#notes'}, 20).length, 20);
  assert.equal(excerpt({kind: 'note', id: 1, title: 't', detail: '  short\n text ', hash: '#notes'}), 'short text');
});

test('each kind is capped so results stay readable', {skip}, async () => {
  const {searchAll} = await import('../src/search.ts');
  const tasks = Array.from({length: 9}, (_, index) => task(index + 1, `مهمة ${index + 1}`));
  const hits = searchAll({tasks, notes: [], habits: []}, 'مهمة', 'ar', 4);
  assert.equal(hits.filter((hit) => hit.kind === 'task').length, 4);
});

test('the weekly plan belongs to one Monday-based week', {skip}, async () => {
  const {weekStart, cleanGoals, planForWeek, planSection, parsePlan, planGoalLimit, planGoals} = await import('../src/plan.ts');
  assert.equal(planGoals, 3);
  assert.equal(weekStart('2026-12-10'), '2026-12-07', 'Thursday sits in the week starting Monday');
  assert.equal(weekStart('2026-12-07'), '2026-12-07');
  assert.equal(weekStart('2026-12-13'), '2026-12-07', 'Sunday still belongs to the same Monday week');
  assert.equal(weekStart('2026-01-01'), '2025-12-29', 'weeks cross month and year borders');

  assert.deepEqual(cleanGoals(['  a  ', '', 'b', 'c', 'd']), ['a', 'b', 'c'], 'trimmed, blank-free, three at most');
  assert.equal(cleanGoals(['x'.repeat(planGoalLimit + 30)])[0].length, planGoalLimit);

  const plan = {week: '2026-12-07', goals: ['إنهاء التقرير', 'ثلاث تمارين']};
  assert.deepEqual(planForWeek(plan, '2026-12-09'), plan.goals);
  assert.deepEqual(planForWeek(plan, '2026-12-15'), [], 'last week plans do not leak into this one');
  assert.deepEqual(planForWeek(null, '2026-12-09'), []);

  assert.equal(planSection(plan.goals), '1. إنهاء التقرير\n2. ثلاث تمارين');
  assert.equal(planSection([]), '');

  assert.deepEqual(parsePlan('{"week":"2026-12-07","goals":["a"]}')?.goals, ['a']);
  assert.equal(parsePlan('nope'), null);
  assert.equal(parsePlan('{"week":"x","goals":["a"]}'), null);
  assert.equal(parsePlan('{"week":"2026-12-07","goals":[]}'), null, 'an empty plan is no plan');
  assert.deepEqual(parsePlan('{"week":"2026-12-07","goals":["a",3,null]}')?.goals, ['a'], 'non-strings are dropped');
});

test('notes keep pinned first and honour every sort mode', {skip}, async () => {
  const {sortNotes, noteSorts, isNoteSort} = await import('../src/notesView.ts');
  const notes = [
    note(1, 'Bravo', '', {updatedAt: '2026-12-08T08:00:00.000Z'}),
    note(2, 'alpha', '', {updatedAt: '2026-12-10T08:00:00.000Z'}),
    note(3, 'Charlie', '', {updatedAt: '2026-12-06T08:00:00.000Z'}),
    note(4, 'plan', '', {updatedAt: '2026-12-01T08:00:00.000Z'}),
  ];
  assert.deepEqual(noteSorts, ['updated', 'oldest', 'title']);
  assert.equal(isNoteSort('title'), true);
  assert.equal(isNoteSort('nope'), false);

  assert.deepEqual(sortNotes(notes, [], 'updated', 'en').map((row) => row.id), [2, 1, 3, 4]);
  assert.deepEqual(sortNotes(notes, [], 'oldest', 'en').map((row) => row.id), [4, 3, 1, 2]);
  assert.deepEqual(sortNotes(notes, [], 'title', 'en').map((row) => row.id), [2, 1, 3, 4], 'case-insensitive alphabetical');
  assert.deepEqual(sortNotes(notes, [3], 'updated', 'en').map((row) => row.id), [3, 2, 1, 4], 'a pinned note jumps to the top');
});

test('note ↔ task links stay valid and are pruned with their rows', {skip}, async () => {
  const {parseLinks, toggleLink, linkFor, notesForTask, pruneLinks, readLinks, writeLinks, linksKey} = await import('../src/links.ts');
  assert.equal(linksKey, 'masar.links.v1');
  assert.deepEqual(parseLinks(null), {});
  assert.deepEqual(parseLinks('[]'), {});
  assert.deepEqual(parseLinks('nope'), {});
  assert.deepEqual(parseLinks('{"7":3,"x":4,"8":"5","9":0}'), {'7': 3}, 'only positive integer task ids survive');

  const one = toggleLink({}, 7, 3);
  assert.deepEqual(one, {'7': 3});
  assert.equal(linkFor(one, 7), 3);
  assert.deepEqual(toggleLink(one, 7, 3), {}, 'toggling the same target unlinks');
  assert.deepEqual(toggleLink(one, 7, 5), {'7': 5}, 'a new target replaces the old one');
  assert.equal(notesForTask({'7': 3, '8': 3, '9': 4}, 3), 2);

  assert.deepEqual(pruneLinks({'7': 3, '8': 4}, [{id: 7}], [{id: 3}]), {'7': 3}, 'deleted notes and tasks drop their links');

  const storage = {map: new Map(), getItem(key) {return this.map.get(key) ?? null;}, setItem(key, value) {this.map.set(key, value);}};
  assert.deepEqual(readLinks(storage), {});
  writeLinks({'7': 3}, storage);
  assert.deepEqual(readLinks(storage), {'7': 3});
  assert.deepEqual(readLinks(null), {});
  assert.deepEqual(writeLinks({'7': 3}, null), {'7': 3});
});

test('the return summary only fires after a real absence', {skip}, async () => {
  const {readVisit, writeVisit, shouldSummarize, changedSince, visitGap, visitKey} = await import('../src/visit.ts');
  assert.equal(visitKey, 'masar.lastVisit.v1');
  assert.equal(visitGap, 6 * 60 * 60 * 1000);

  const storage = {map: new Map(), getItem(key) {return this.map.get(key) ?? null;}, setItem(key, value) {this.map.set(key, value);}};
  assert.equal(readVisit(storage), null);
  writeVisit(1_000, storage);
  assert.equal(readVisit(storage), 1_000);
  assert.equal(readVisit(null), null);

  const now = 10_000_000;
  assert.equal(shouldSummarize(null, now), false);
  assert.equal(shouldSummarize(now - visitGap + 1, now), false, 'a quick reload stays quiet');
  assert.equal(shouldSummarize(now - visitGap, now), true);

  const since = Date.parse('2026-12-10T08:00:00.000Z');
  const data = {
    tasks: [task(1, 'a', {updatedAt: '2026-12-10T09:00:00.000Z'}), task(2, 'b', {updatedAt: '2026-12-10T07:00:00.000Z'})],
    notes: [note(1, 'n', '', {updatedAt: '2026-12-10T10:00:00.000Z'})],
    habits: [habit(1, 'h')],
    sessions: [session('s1', '2026-12-10T09:30:00.000Z'), session('s2', '2026-12-09T09:30:00.000Z')],
  };
  assert.equal(changedSince(data, since), 3, 'two newer rows plus one newer session');
  assert.equal(changedSince({tasks: [], notes: [], habits: [], sessions: []}, since), 0);
});

test('the dashboard knows how much of today is left', {skip}, async () => {
  const {remainingToday} = await import('../src/time.ts');
  assert.equal(remainingToday(new Date(2026, 11, 10, 23, 30, 0)), 30 * 60 * 1000);
  assert.equal(remainingToday(new Date(2026, 11, 10, 0, 0, 0)), 24 * 60 * 60 * 1000);
  assert.equal(remainingToday(new Date(2026, 11, 10, 12, 0, 0)), 12 * 60 * 60 * 1000);
});

test('choosing a link replaces or clears it without touching other notes', {skip}, async () => {
  const {setNoteLink} = await import('../src/links.ts');
  assert.deepEqual(setNoteLink({'7': 3, '8': 4}, 7, 5), {'7': 5, '8': 4});
  assert.deepEqual(setNoteLink({'7': 3, '8': 4}, 7, null), {'8': 4});
  assert.deepEqual(setNoteLink({}, 9, 1), {'9': 1}, 'an empty map gains the link');
});

test('note sort and view preferences survive storage safely', {skip}, async () => {
  const {readNoteSort, writeNoteSort, readNoteView, writeNoteView, notesSortKey, notesViewKey} = await import('../src/notesView.ts');
  const storage = {map: new Map(), getItem(key) {return this.map.get(key) ?? null;}, setItem(key, value) {this.map.set(key, value);}};
  assert.equal(notesSortKey, 'masar.notes.sort.v1');
  assert.equal(notesViewKey, 'masar.notes.view.v1');
  assert.equal(readNoteSort(storage), 'updated');
  assert.equal(writeNoteSort('title', storage), 'title');
  assert.equal(readNoteSort(storage), 'title');
  storage.setItem(notesSortKey, 'garbage');
  assert.equal(readNoteSort(storage), 'updated', 'an unknown mode falls back safely');
  assert.equal(readNoteView(storage), 'cards');
  writeNoteView('compact', storage);
  assert.equal(readNoteView(storage), 'compact');
  assert.equal(readNoteSort(null), 'updated');
  assert.equal(readNoteView(null), 'cards');
});
