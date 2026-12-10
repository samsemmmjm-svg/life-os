import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';

test('a double tap sends one request, not two', {skip}, async () => {
  const {pressGuard} = await import('../src/pressGuard.ts');
  const guard = pressGuard();

  assert.equal(guard.hold(), true, 'the first press goes through');
  assert.equal(guard.hold(), false, 'the second press of the same burst is ignored');
  assert.equal(guard.hold(), false, 'and a third one too');
  assert.equal(guard.held, true);
});

test('the button works again after the request settles', {skip}, async () => {
  const {pressGuard} = await import('../src/pressGuard.ts');
  const guard = pressGuard();

  assert.equal(guard.hold(), true);
  guard.release();
  assert.equal(guard.held, false);
  // A later attempt must not be blocked: tasks have to be completable again.
  assert.equal(guard.hold(), true, 'a press after release is accepted');
  guard.release();
  assert.equal(guard.hold(), true, 'and again, indefinitely');
});

test('guards do not share state between rows', {skip}, async () => {
  const {pressGuard} = await import('../src/pressGuard.ts');
  const first = pressGuard();
  const second = pressGuard();

  assert.equal(first.hold(), true);
  assert.equal(second.hold(), true, 'one row being busy never blocks another row');
  first.release();
  assert.equal(second.held, true, 'releasing one guard leaves the other alone');
});
