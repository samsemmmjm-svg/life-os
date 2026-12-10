import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';

const memory = () => {
  const rows = new Map();
  return {rows, getItem: (key) => rows.get(key) ?? null, setItem: (key, value) => rows.set(key, value)};
};

test('scroll offsets are remembered per page and only for real pages', {skip}, async () => {
  const {readScroll, writeScroll, scrollTopFor, scrollKey, scrollPages} = await import('../src/scroll.ts');
  const storage = memory();
  assert.deepEqual(readScroll(storage), {});
  assert.equal(scrollTopFor(readScroll(storage), 'home'), 0);

  writeScroll('home', 420.6, storage);
  writeScroll('tasks', 0, storage);
  assert.deepEqual(readScroll(storage), {home: 421, tasks: 0});
  assert.equal(scrollTopFor(readScroll(storage), 'tasks'), 0);

  writeScroll('settings', 900, storage);
  assert.deepEqual(readScroll(storage), {home: 421, tasks: 0}, 'a page that does not exist is ignored');
  writeScroll('home', -5, storage);
  assert.equal(readScroll(storage).home, 421, 'a negative offset is ignored');

  storage.setItem(scrollKey, '{"home": 120, "x": 10, "tasks": "far"}');
  assert.deepEqual(readScroll(storage), {home: 120}, 'corrupt entries are dropped');
  storage.setItem(scrollKey, 'oops');
  assert.deepEqual(readScroll(storage), {});
  assert.equal(readScroll(null).home, undefined);
  assert.equal(scrollPages.includes('stats'), true);
});

test('a download reminder appears only with data and an old copy', {skip}, async () => {
  const {reminderDue, readLastExport, writeLastExport, lastExportKey, daysSince, reminderDays, snoozeDays, readSnooze, snoozeReminder} = await import('../src/backupReminder.ts');
  const now = Date.UTC(2026, 11, 10, 12, 0, 0);
  assert.equal(reminderDays, 14);
  assert.equal(snoozeDays, 7);

  assert.equal(reminderDue({lastExport: null, now, hasData: false}), false, 'an empty app is never nagged');
  assert.equal(reminderDue({lastExport: null, now, hasData: true}), true, 'data and no copy at all');
  assert.equal(reminderDue({lastExport: now - 5 * 86_400_000, now, hasData: true}), false, 'a fresh copy is enough');
  assert.equal(reminderDue({lastExport: now - 20 * 86_400_000, now, hasData: true}), true, 'an old copy asks again');

  const until = now + 7 * 86_400_000;
  assert.equal(reminderDue({lastExport: null, now, hasData: true, snoozedUntil: until}), false, 'snoozed');
  assert.equal(reminderDue({lastExport: null, now: until + 1, hasData: true, snoozedUntil: until}), true, 'after the snooze');

  assert.equal(daysSince(now - 3.5 * 86_400_000, now), 3);

  const storage = memory();
  assert.equal(readLastExport(storage), null);
  const saved = writeLastExport(now, storage);
  assert.equal(saved, now);
  assert.equal(readLastExport(storage), now);
  storage.setItem(lastExportKey, 'later');
  assert.equal(readLastExport(storage), null, 'junk is ignored');
  assert.equal(writeLastExport(now, null), null);

  const snoozed = snoozeReminder(now, storage);
  assert.equal(snoozed, until);
  assert.equal(readSnooze(storage), until);
  storage.setItem('masar.export.snooze.v1', 'never');
  assert.equal(readSnooze(storage), null);
});
