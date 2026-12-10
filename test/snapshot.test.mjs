import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';
const date = '2026-12-10';

const memory = () => {
  const rows = new Map();
  return {
    rows,
    getItem: (key) => rows.get(key) ?? null,
    setItem: (key, value) => rows.set(key, value),
    removeItem: (key) => rows.delete(key),
  };
};

test('a saved bootstrap is readable again for the same day only', {skip}, async () => {
  const {readSnapshot, writeSnapshot, snapshotFor} = await import('../src/snapshot.ts');
  const storage = memory();
  const data = {tasks: [{id: 1}], notes: [], habits: [], sessions: [], timerSettings: {focusMinutes: 25, breakMinutes: 5}};
  const saved = writeSnapshot(date, data, storage, 1_000);
  assert.deepEqual(saved, {savedAt: 1_000, date, data});
  assert.deepEqual(snapshotFor(readSnapshot(storage), date)?.data, data);
  assert.equal(snapshotFor(readSnapshot(storage), '2026-12-11'), null, 'yesterday is not today');
});

test('broken or foreign payloads are ignored instead of crashing the boot', {skip}, async () => {
  const {readSnapshot, snapshotKey} = await import('../src/snapshot.ts');
  const cases = [
    'not json',
    '[]',
    JSON.stringify({savedAt: 'now', date, data: {}}),
    JSON.stringify({savedAt: Number.NaN, date, data: {}}),
    JSON.stringify({savedAt: 1, date: '10/12/2026', data: {}}),
    JSON.stringify({savedAt: 1, date, data: null}),
    JSON.stringify({date, data: {}}),
  ];
  for (const raw of cases) {
    const storage = memory();
    storage.setItem(snapshotKey, raw);
    assert.equal(readSnapshot(storage), null, raw);
  }
  assert.equal(readSnapshot(memory()), null, 'empty storage');
  assert.equal(readSnapshot(null), null, 'no storage at all');
});

test('storage failures never throw', {skip}, async () => {
  const {readSnapshot, writeSnapshot, clearSnapshot, snapshotKey} = await import('../src/snapshot.ts');
  const full = {
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('quota'); },
    removeItem: () => { throw new Error('blocked'); },
  };
  assert.equal(readSnapshot(full), null);
  assert.equal(writeSnapshot(date, {tasks: []}, full), null);
  assert.doesNotThrow(() => clearSnapshot(full));
  assert.equal(writeSnapshot('10-12-2026', {tasks: []}, memory()), null, 'invalid day is refused');
});

test('oversized payloads are skipped and a cleared snapshot stays cleared', {skip}, async () => {
  const {readSnapshot, writeSnapshot, clearSnapshot, snapshotLimit} = await import('../src/snapshot.ts');
  const storage = memory();
  assert.equal(writeSnapshot(date, {blob: 'x'.repeat(snapshotLimit)}, storage), null);
  writeSnapshot(date, {tasks: []}, storage);
  assert.ok(readSnapshot(storage));
  clearSnapshot(storage);
  assert.equal(readSnapshot(storage), null);
});

test('age helpers mark a day-old copy as old', {skip}, async () => {
  const {snapshotAge, snapshotIsOld, snapshotFreshFor} = await import('../src/snapshot.ts');
  const now = 10 * snapshotFreshFor;
  assert.equal(snapshotAge(now - 5_000, now), 5_000);
  assert.equal(snapshotAge(now + 5_000, now), 0, 'a future stamp never goes negative');
  assert.equal(snapshotIsOld(now - 60_000, now), false);
  assert.equal(snapshotIsOld(now - snapshotFreshFor - 1, now), true);
});
