import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';

test('the splash plays once per app open and never for reduced motion', {skip}, async () => {
  const {resetSplash, requestSplash, shouldPlaySplash} = await import('../src/splash.ts');

  assert.equal(shouldPlaySplash({shown: false, reducedMotion: false}), true);
  assert.equal(shouldPlaySplash({shown: true, reducedMotion: false}), false, 'a second render must not replay it');
  assert.equal(shouldPlaySplash({shown: false, reducedMotion: true}), false, 'reduced motion skips it');
  assert.equal(shouldPlaySplash({shown: true, reducedMotion: true}), false);

  resetSplash();
  assert.equal(requestSplash(), true, 'first open plays');
  assert.equal(requestSplash(), false, 'later calls in the same open stay silent');
  resetSplash();
});

test('the splash timing stays inside the 1.5–2s request', {skip}, async () => {
  const {splashDuration, splashFadeOut} = await import('../src/splash.ts');
  assert.ok(splashDuration >= 1500 && splashDuration <= 2000, `${splashDuration}ms is outside 1.5–2s`);
  assert.ok(splashFadeOut > 0 && splashFadeOut < splashDuration, 'the fade-out must end before the timer');
  // index.css mirrors these numbers: fade-out starts at 1.44s and lasts 360ms.
  assert.equal(splashDuration - splashFadeOut, 1440);
});
