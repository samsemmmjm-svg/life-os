import assert from 'node:assert/strict';
import test from 'node:test';
import {emptyState, complete} from '../src/plan.mjs';
import {KEY, clear, exportText, importText, load, sanitize, save} from '../src/store.mjs';

function memoryStorage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, String(value)),
    removeItem: (key) => void data.delete(key),
    size: () => data.size,
  };
}

const sample = () => complete(emptyState({startPage: 5, pagesPerDay: 2, startDate: '2026-12-01'}), {newPages: [5, 6]}, '2026-12-01');

test('a saved plan comes back exactly as it went in', () => {
  const storage = memoryStorage();
  const state = sample();
  assert.equal(save(state, storage), true);
  assert.deepEqual(load(storage), state);
  assert.ok(storage.getItem(KEY));
});

test('junk in storage never breaks the app', () => {
  for (const junk of ['{', 'null', '[]', '"text"', '{"startPage":1}', '{"startDate":"2026-02-30"}']) {
    assert.equal(load(memoryStorage({[KEY]: junk})), null, `${junk} must be refused`);
  }
  assert.equal(load(memoryStorage()), null);
});

test('restoring a plan keeps the log and the schedule', () => {
  const storage = memoryStorage();
  const state = sample();
  save(state, storage);
  load(storage);
  const restored = load(storage);
  assert.equal(restored.memorized[5], '2026-12-01');
  assert.equal(restored.reviews[5].due, '2026-12-02');
  assert.deepEqual(restored.log['2026-12-01'].new, [5, 6]);
});

test('clearing leaves nothing behind', () => {
  const storage = memoryStorage();
  save(sample(), storage);
  clear(storage);
  assert.equal(load(storage), null);
});

test('an exported backup round-trips through import', () => {
  const state = sample();
  const text = exportText(state);
  assert.match(text, /"app": "wirdi"/);
  assert.ok(text.includes('"exportedAt"'));
  assert.deepEqual(importText(text), state);
  assert.deepEqual(importText(JSON.stringify(state)), state, 'a bare state is accepted too');
});

test('a bad import is refused with a readable reason', () => {
  assert.throws(() => importText('not json'), /نسخة احتياطية/);
  assert.throws(() => importText('{"state": {"startPage": "x"}}'), /خطة حفظ/);
});

test('imported numbers are clamped to what the plan can hold', () => {
  const state = sanitize({
    startPage: 2000, pagesPerDay: 90, startDate: '2026-12-01',
    memorized: {5: '2026-12-01', 9999: '2026-12-01', 7: 'junk'},
    reviews: {5: {due: '2026-12-02', reps: 3}, 6: {due: 'junk'}},
    log: {'2026-12-01': {new: [5, 5000], review: []}, 'junk': {new: [1], review: []}},
  });
  assert.equal(state.startPage, 1, 'a page beyond the mushaf falls back to the first');
  assert.equal(state.pagesPerDay, 1, 'a plan of 90 pages a day is not a plan');
  assert.deepEqual(Object.keys(state.memorized), ['5']);
  assert.deepEqual(Object.keys(state.reviews), ['5']);
  assert.deepEqual(state.log['2026-12-01'].new, [5]);
  assert.equal(Object.keys(state.log).length, 1);
});
