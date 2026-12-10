import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';

test('one-off animations play once per page load', {skip}, async () => {
  const {playOnce, resetMotion} = await import('../src/motion.ts');
  resetMotion();
  assert.equal(playOnce('week-bars'), true);
  assert.equal(playOnce('week-bars'), false, 'a second navigation must not replay it');
  assert.equal(playOnce('other'), true, 'each key is independent');
  resetMotion();
  assert.equal(playOnce('week-bars'), true, 'a reload starts a new page load');
});

test('reduced motion is off in a headless environment', {skip}, async () => {
  const motion = await import('../src/motion.ts');
  assert.equal(motion.prefersReducedMotion(), false);
  const splash = await import('../src/splash.ts');
  assert.equal(typeof splash.prefersReducedMotion, 'function', 'the splash still exposes the shared policy');
});
