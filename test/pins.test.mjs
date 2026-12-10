import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';

test('pin storage tolerates missing, corrupt and foreign entries', {skip}, async () => {
  const {parsePins, pinLimit, pinKey} = await import('../src/pins.ts');
  assert.equal(pinKey, 'masar.notes.pinned.v1');
  assert.deepEqual(parsePins(null), []);
  assert.deepEqual(parsePins(''), []);
  assert.deepEqual(parsePins('not json'), []);
  assert.deepEqual(parsePins('{"a":1}'), []);
  assert.deepEqual(parsePins('[1,"2",-3,1.5,0,2,1]'), [1, 2], 'only positive integers, no duplicates');
  assert.equal(parsePins(JSON.stringify(Array.from({length: pinLimit + 40}, (_, index) => index + 1))).length, pinLimit);
});

test('toggling pins adds and removes a single id', {skip}, async () => {
  const {togglePin, isPinned} = await import('../src/pins.ts');
  const first = togglePin([], 7);
  assert.deepEqual(first, [7]);
  assert.equal(isPinned(first, 7), true);
  assert.deepEqual(togglePin(first, 7), []);
  assert.deepEqual(togglePin([7, 3], 9), [7, 3, 9]);
  assert.deepEqual(togglePin([7, 3], 3), [7]);
});

test('deleted notes never leave stale pins behind', {skip}, async () => {
  const {prunePins} = await import('../src/pins.ts');
  assert.deepEqual(prunePins([1, 2, 3], [{id: 3}, {id: 1}]), [1, 3]);
  assert.deepEqual(prunePins([4], []), []);
});

test('pinned notes come first and each group keeps its own ordering', {skip}, async () => {
  const {sortPinned} = await import('../src/pins.ts');
  const notes = [
    {id: 1, updatedAt: '2026-12-10'},
    {id: 2, updatedAt: '2026-12-09'},
    {id: 3, updatedAt: '2026-12-08'},
    {id: 4, updatedAt: '2026-12-07'},
  ];
  const newest = (a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id;
  assert.deepEqual(sortPinned(notes, [3, 1], newest).map((note) => note.id), [1, 3, 2, 4], 'pinned first, newest first inside each group');
  assert.deepEqual(sortPinned(notes, [], newest).map((note) => note.id), [1, 2, 3, 4], 'no pins keeps the base order');
  assert.deepEqual(sortPinned(notes, [99], newest).map((note) => note.id), [1, 2, 3, 4], 'unknown pins are ignored');
  assert.deepEqual(notes.map((note) => note.id), [1, 2, 3, 4], 'the input array is not mutated');
});

test('reading and writing pins survives missing or hostile storage', {skip}, async () => {
  const {readPins, writePins, pinKey} = await import('../src/pins.ts');
  const store = new Map();
  const fake = {getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value)};

  assert.deepEqual(readPins(null), [], 'no storage means no crash');
  assert.deepEqual(writePins([5], null), [5]);

  assert.deepEqual(readPins(fake), []);
  writePins([5, 2], fake);
  assert.equal(store.get(pinKey), '[5,2]');
  assert.deepEqual(readPins(fake), [5, 2]);

  const hostile = {getItem: () => {throw new Error('denied');}, setItem: () => {throw new Error('quota');}};
  assert.deepEqual(readPins(hostile), []);
  assert.deepEqual(writePins([1], hostile), [1], 'a failed write still returns the in-memory pins');
});
