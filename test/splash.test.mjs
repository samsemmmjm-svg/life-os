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

test('the splash leaves as soon as the day is ready, inside a short budget', {skip}, async () => {
  const {splashMin, splashMax, splashFadeOut, shouldStopSplash} = await import('../src/splash.ts');
  assert.ok(splashMin >= 500 && splashMin <= 900, `${splashMin}ms is too long for the first usable frame`);
  assert.ok(splashMax > splashMin && splashMax <= 1400, `${splashMax}ms is longer than the 1.4s budget`);
  assert.ok(splashFadeOut > 0 && splashFadeOut < splashMin, 'the fade fits inside the minimum');

  assert.equal(shouldStopSplash({elapsed: 0, ready: true}), false, 'a ready app still shows the mark for a moment');
  assert.equal(shouldStopSplash({elapsed: splashMin - 1, ready: true}), false);
  assert.equal(shouldStopSplash({elapsed: splashMin, ready: true}), true);
  assert.equal(shouldStopSplash({elapsed: splashMin, ready: false}), false, 'a slow load keeps the cover');
  assert.equal(shouldStopSplash({elapsed: splashMax - 1, ready: false}), false);
  assert.equal(shouldStopSplash({elapsed: splashMax, ready: false}), true, 'a stuck load never hides the screen');
  assert.equal(shouldStopSplash({elapsed: Number.NaN, ready: true}), false);
  assert.equal(shouldStopSplash({elapsed: -5, ready: true}), false);
});
