import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';

const fake = () => {
  const map = new Map();
  return {map, getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: (key) => map.delete(key)};
};

test('drafts round-trip through storage under a namespaced key', {skip}, async () => {
  const {readDraft, writeDraft, clearDraft, draftKey, draftPrefix} = await import('../src/drafts.ts');
  const storage = fake();
  assert.equal(draftKey('note.new'), `${draftPrefix}note.new`);

  assert.equal(readDraft('note.new', storage), null);
  writeDraft('note.new', {title: 'Half idea', body: ''}, storage);
  assert.deepEqual(readDraft('note.new', storage), {title: 'Half idea', body: ''});

  clearDraft('note.new', storage);
  assert.equal(readDraft('note.new', storage), null);
});

test('blank, corrupt and foreign drafts are ignored', {skip}, async () => {
  const {readDraft, isEmptyDraft, writeDraft, draftPrefix} = await import('../src/drafts.ts');
  const storage = fake();
  assert.equal(isEmptyDraft({title: '   ', body: ''}), true);
  assert.equal(isEmptyDraft({title: 'x'}), false);

  writeDraft('task.new', {title: '  '}, storage);
  assert.equal(readDraft('task.new', storage), null, 'an all-blank draft is not restored');

  storage.setItem(`${draftPrefix}note.new`, 'not json');
  assert.equal(readDraft('note.new', storage), null);

  storage.setItem(`${draftPrefix}note.new`, '["a"]');
  assert.equal(readDraft('note.new', storage), null);

  storage.setItem(`${draftPrefix}note.new`, '{"title":"Keep","count":3}');
  assert.deepEqual(readDraft('note.new', storage), {title: 'Keep'}, 'non-string fields are dropped');
});

test('missing or hostile storage never throws', {skip}, async () => {
  const {readDraft, writeDraft, clearDraft} = await import('../src/drafts.ts');
  const hostile = {getItem: () => {throw new Error('denied');}, setItem: () => {throw new Error('quota');}, removeItem: () => {throw new Error('denied');}};
  assert.equal(readDraft('x', null), null);
  assert.equal(readDraft('x', hostile), null);
  assert.deepEqual(writeDraft('x', {a: 'b'}, hostile), {a: 'b'});
  clearDraft('x', hostile);
  clearDraft('x', null);
});
