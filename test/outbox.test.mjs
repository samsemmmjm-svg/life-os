import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';

const fake = () => {
  const map = new Map();
  return {map, getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value)};
};

test('the outbox keeps valid operations oldest first and dedupes ids', {skip}, async () => {
  const {parseOutbox, enqueue, dequeue, outboxCount, outboxKey, outboxLimit} = await import('../src/outbox.ts');
  assert.equal(outboxKey, 'masar.outbox.v1');
  assert.equal(outboxLimit, 50);

  const first = enqueue([], {id: 'a', kind: 'task', op: 'create', body: {title: 'One'}, at: 2});
  const second = enqueue(first, {id: 'b', kind: 'note', op: 'create', body: {title: 'Two'}, at: 1});
  assert.deepEqual(second.map((op) => op.id), ['b', 'a'], 'oldest first');
  assert.equal(outboxCount(second), 2);

  const replaced = enqueue(second, {id: 'a', kind: 'task', op: 'create', body: {title: 'One again'}, at: 3});
  assert.deepEqual(replaced.map((op) => op.id), ['b', 'a']);
  assert.equal(replaced.length, 2, 'the same op id is replaced, not duplicated');

  assert.deepEqual(dequeue(replaced, 'b').map((op) => op.id), ['a']);
});

test('the outbox rejects corrupt entries and caps its size', {skip}, async () => {
  const {parseOutbox, outboxLimit} = await import('../src/outbox.ts');
  assert.deepEqual(parseOutbox(null), []);
  assert.deepEqual(parseOutbox('nope'), []);
  assert.deepEqual(parseOutbox('{"a":1}'), []);
  assert.deepEqual(parseOutbox('[{"id":"a"},{"id":"b","kind":"task","op":"create","at":1}]').map((op) => op.id), ['b']);
  assert.deepEqual(parseOutbox('[{"id":"c","kind":"session","op":"create","at":1}]'), [], 'unknown kinds are dropped');
  assert.deepEqual(parseOutbox('[{"id":"u","kind":"task","op":"update","at":1}]'), [], 'an update needs a target row');
  assert.deepEqual(parseOutbox('[{"id":"u","kind":"habit","op":"update","targetId":3,"day":"10/12/2026","at":1}]'), [], 'a bad day is dropped');

  const many = Array.from({length: outboxLimit + 10}, (_, index) => ({id: `op-${index}`, kind: 'task', op: 'create', at: index}));
  const parsed = parseOutbox(JSON.stringify(many));
  assert.equal(parsed.length, outboxLimit);
  assert.equal(parsed.at(-1).id, `op-${outboxLimit + 9}`, 'the newest operations survive');
});

test('queued work survives storage and offline failures are recognisable', {skip}, async () => {
  const {readOutbox, writeOutbox, isOfflineError} = await import('../src/outbox.ts');
  const storage = fake();
  assert.deepEqual(readOutbox(null), []);
  assert.deepEqual(readOutbox(storage), []);

  const op = {id: 'x', kind: 'note', op: 'create', body: {title: 'Offline'}, at: 5};
  writeOutbox([op], storage);
  assert.deepEqual(readOutbox(storage), [op]);
  assert.deepEqual(writeOutbox([op], null), [op]);

  assert.equal(isOfflineError({status: 0, message: 'network'}), true);
  assert.equal(isOfflineError({status: 500}), false);
  assert.equal(isOfflineError(new Error('boom')), false);
  assert.equal(isOfflineError(null), false);
});

test('edits coalesce per row, merge into queued creates and lose to deletes', {skip}, async () => {
  const {enqueue, enqueueUpdate, updateId} = await import('../src/outbox.ts');
  const edit = (targetId, body, day) => ({id: 'x', kind: 'task', op: 'update', targetId, body, day, at: 10});

  // two edits to the same row replace each other instead of piling up
  const once = enqueueUpdate([], edit(7, {title: 'First'}));
  const twice = enqueueUpdate(once, edit(7, {title: 'Second'}));
  assert.equal(twice.length, 1);
  assert.deepEqual(twice[0].body, {title: 'Second'});
  assert.equal(twice[0].id, updateId('task', 7));

  // a habit day gets its own slot
  const habitA = enqueueUpdate([], {id: 'a', kind: 'habit', op: 'update', targetId: 4, body: {done: true}, day: '2026-12-10', at: 1});
  const habitB = enqueueUpdate(habitA, {id: 'b', kind: 'habit', op: 'update', targetId: 4, body: {done: false}, day: '2026-12-09', at: 2});
  assert.equal(habitB.length, 2, 'different days stay separate');

  // a pending delete wins over an edit
  const deleting = enqueue([], {id: 'delete-task-7', kind: 'task', op: 'delete', targetId: 7, at: 1});
  assert.deepEqual(enqueueUpdate(deleting, edit(7, {title: 'Late'})), deleting);

  // editing a row that only exists as a queued create folds into that create
  const created = enqueue([], {id: 'create-task-5', kind: 'task', op: 'create', body: {title: 'Temp'}, targetId: -5, at: 5});
  const merged = enqueueUpdate(created, edit(-5, {title: 'Temp edited'}));
  assert.equal(merged.length, 1, 'no extra operation for a temp row');
  assert.deepEqual(merged[0].body, {title: 'Temp edited'});

  // an edit for an unknown temp row is simply ignored
  assert.deepEqual(enqueueUpdate([], edit(-9, {title: 'Ghost'})), []);
});
