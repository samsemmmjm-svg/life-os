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
  assert.deepEqual(parseOutbox('[{"id":"c","kind":"habit","op":"create","at":1}]'), []);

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
