import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';
const minute = 60_000;

test('the clock ticks once a second, and never faster', {skip}, async () => {
  const {tickMs} = await import('../src/timerClock.ts');

  assert.equal(tickMs, 1_000, 'one tick per second is all the mm:ss display needs');
  assert.equal(1_000 % tickMs, 0, 'a tick must divide a second exactly');
});

test('a running session counts down to its deadline', {skip}, async () => {
  const {remainingAt} = await import('../src/timerClock.ts');
  const deadline = 1_000_000 + 25 * minute;

  assert.equal(remainingAt({deadline, remaining: 25 * minute}, 1_000_000), 25 * minute, 'full session at the start');
  assert.equal(remainingAt({deadline, remaining: 25 * minute}, 1_000_000 + 10 * minute), 15 * minute, 'ten minutes in');
  assert.equal(remainingAt({deadline, remaining: 25 * minute}, deadline), 0, 'ends exactly at the deadline');
  assert.equal(remainingAt({deadline, remaining: 25 * minute}, deadline + 5 * minute), 0, 'never goes negative');
});

test('a paused session holds its remainder, and resuming keeps it', {skip}, async () => {
  const {deadlineFrom, remainingAt} = await import('../src/timerClock.ts');
  const paused = {deadline: null, remaining: 9 * minute};

  // Paused: the wall clock moves on, the session does not.
  assert.equal(remainingAt(paused, 5_000_000), 9 * minute);
  assert.equal(remainingAt({deadline: null, remaining: -1}, 0), 0, 'a corrupt remainder cannot go below zero');

  // Resuming rebuilds the deadline from the remainder, so the pause is not deducted.
  const resumedAt = 5_000_000;
  const deadline = deadlineFrom(paused.remaining, resumedAt);
  assert.equal(deadline, resumedAt + 9 * minute);
  assert.equal(remainingAt({deadline, remaining: paused.remaining}, resumedAt), 9 * minute);
  assert.equal(remainingAt({deadline, remaining: paused.remaining}, resumedAt + 4 * minute), 5 * minute);
});

test('a session becomes due at its deadline, not a tick before', {skip}, async () => {
  const {isDue} = await import('../src/timerClock.ts');
  const deadline = 2_000_000;

  assert.equal(isDue({deadline, remaining: 0}, deadline - 1), false, 'one millisecond early is still running');
  assert.equal(isDue({deadline, remaining: 0}, deadline), true, 'exactly on the deadline it is due');
  assert.equal(isDue({deadline, remaining: 0}, deadline + 1), true, 'late is still due — a sleeping tab must not lose the session');
  assert.equal(isDue({deadline: null, remaining: 0}, deadline + minute), false, 'a paused timer is never due');
});

test('a whole session reads the same at every second of its life', {skip}, async () => {
  const {deadlineFrom, isDue, remainingAt, tickMs} = await import('../src/timerClock.ts');
  const startedAt = 1_000_000;
  const state = {deadline: deadlineFrom(25 * minute, startedAt), remaining: 25 * minute};

  const seen = [];
  for (let now = startedAt; now <= startedAt + 25 * minute; now += tickMs) {
    seen.push(remainingAt(state, now));
    assert.equal(isDue(state, now), now >= startedAt + 25 * minute);
  }
  assert.equal(new Set(seen).size, seen.length, 'every tick shows a different second');
  assert.equal(seen.at(0), 25 * minute);
  assert.equal(seen.at(-1), 0);
  assert.equal(seen.length, 25 * 60 + 1, 'a 25 minute session is exactly 1500 ticks');
});
