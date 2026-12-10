import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';

test('a deleted row leaves the visible snapshot until it is restored', {skip}, async () => {
  const {hideKey, showKey, pendingKey, visibleData, undoWindow} = await import('../src/undo.ts');
  const data = {
    tasks: [{id: 1}, {id: 2}],
    notes: [{id: 7}],
    habits: [{id: 3}],
    sessions: [{id: 's-1'}],
    timerSettings: {focusMinutes: 25, breakMinutes: 5},
  };

  assert.equal(undoWindow, 10_000);
  assert.equal(pendingKey('tasks', 2), 'tasks:2');

  const hidden = hideKey(hideKey(new Set(), 'tasks:2'), 'notes:7');
  const view = visibleData(data, hidden);
  assert.deepEqual(view.tasks.map((row) => row.id), [1]);
  assert.deepEqual(view.notes, []);
  assert.equal(view.timerSettings.focusMinutes, 25, 'unrelated data is untouched');
  assert.deepEqual(data.tasks.map((row) => row.id), [1, 2], 'the source snapshot is not mutated');

  const restored = visibleData(data, showKey(hidden, 'tasks:2'));
  assert.deepEqual(restored.tasks.map((row) => row.id), [1, 2]);
  assert.deepEqual(restored.notes, [], 'other pending rows stay hidden');
});

test('hiding is idempotent and removing a missing key is a no-op', {skip}, async () => {
  const {hideKey, showKey} = await import('../src/undo.ts');
  const once = hideKey(new Set(), 'habits:4');
  assert.equal(hideKey(once, 'habits:4'), once, 'same set instance when nothing changes');
  const empty = new Set();
  assert.equal(showKey(empty, 'habits:9'), empty);
});

test('the visible snapshot keeps the session ids the app already uses', {skip}, async () => {
  const {hideKey, visibleData} = await import('../src/undo.ts');
  const data = {tasks: [], notes: [], habits: [], sessions: [{id: 'abc'}, {id: 'def'}]};
  assert.deepEqual(visibleData(data, hideKey(new Set(), 'sessions:abc')).sessions, [{id: 'def'}]);
  assert.equal(visibleData(data, new Set()), data, 'no pending rows returns the same object');
});
