import assert from 'node:assert/strict';
import test from 'node:test';
import {currentStep, decide, startSession, summarize} from '../src/session.mjs';

test('the session walks reviews first, then the new pages', () => {
  const session = startSession({newPages: [10, 11], reviewPages: [2, 5]});
  assert.deepEqual(session.queue.map((step) => step.page), [2, 5, 10, 11]);
  assert.equal(currentStep(session).kind, 'review');
});

test('each decision advances exactly one step and never twice', () => {
  let session = startSession({newPages: [1, 2]});
  session = decide(session, 'done');
  session = decide(session, 'struggle');
  assert.equal(summarize(session).done.length, 1);
  assert.equal(summarize(session).struggled.length, 1);
  assert.equal(currentStep(session), null, 'the queue is finished');
  const after = decide(session, 'done');
  assert.equal(after.index, session.index, 'deciding after the end changes nothing');
});

test('leaving early keeps what was decided and reports what stayed', () => {
  let session = startSession({newPages: [1, 2, 3]});
  session = decide(session, 'done');
  const report = summarize(session);
  assert.equal(report.done.length, 1);
  assert.equal(report.skipped.length, 2);
  assert.equal(report.finished, false);
  assert.equal(report.total, 3);
});

test('an empty plan produces an empty session rather than a broken one', () => {
  const session = startSession({});
  assert.equal(session.queue.length, 0);
  assert.equal(currentStep(session), null);
  assert.equal(summarize(session).finished, true);
});
