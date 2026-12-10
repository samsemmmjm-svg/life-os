import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';

test('a locale chunk is fetched once, even by concurrent callers', {skip}, async () => {
  const {createLocaleLoader} = await import('../src/i18n/lazy.ts');
  let calls = 0;
  const loader = createLocaleLoader({
    en: async () => {calls += 1; return {'nav.focus': 'Focus'};},
  });

  const [first, second] = await Promise.all([loader.load('en'), loader.load('en')]);
  assert.equal(calls, 1, 'two callers share one request');
  assert.deepEqual(first, second);
  assert.deepEqual(await loader.load('en'), {'nav.focus': 'Focus'});
  assert.equal(calls, 1, 'a third call is answered from memory');
  assert.deepEqual(loader.get('en'), {'nav.focus': 'Focus'});
});

test('a failed load is not cached, so it can be retried', {skip}, async () => {
  const {createLocaleLoader} = await import('../src/i18n/lazy.ts');
  let calls = 0;
  const loader = createLocaleLoader({
    fr: async () => {
      calls += 1;
      if (calls === 1) throw new Error('offline');
      return {'nav.focus': 'Concentration'};
    },
  });

  assert.equal(await loader.load('fr'), null, 'a failure resolves to null instead of throwing');
  assert.equal(loader.get('fr'), null);
  assert.deepEqual(await loader.load('fr'), {'nav.focus': 'Concentration'}, 'the next attempt succeeds');
  assert.equal(calls, 2);
});

test('locales without a loader are answered without a request', {skip}, async () => {
  const {createLocaleLoader} = await import('../src/i18n/lazy.ts');
  let calls = 0;
  const loader = createLocaleLoader({en: async () => {calls += 1; return {};}});

  assert.equal(await loader.load('ar'), null, 'the default language ships with the app');
  assert.equal(await loader.load('de'), null, 'an unknown locale is refused');
  assert.equal(calls, 0);
  assert.deepEqual(loader.locales(), ['en']);
  assert.equal(loader.get('ar'), null);
});

test('the app can switch language at runtime once the chunk arrives', {skip}, async () => {
  const {dictionaries, ensureLocale, getLocale, isLocaleReady, setLocale, t} = await import('../src/i18n/index.ts');

  assert.equal(isLocaleReady('ar'), true, 'Arabic is always ready');
  assert.equal(isLocaleReady('en'), false, 'English arrives as a chunk');

  assert.equal(await ensureLocale('en'), true);
  assert.equal(isLocaleReady('en'), true);
  assert.equal(dictionaries.en['nav.focus'], 'Focus');

  setLocale('en');
  assert.equal(getLocale(), 'en');
  assert.equal(t('nav.focus'), 'Focus', 'the UI switches once the dictionary is here');

  setLocale('ar');
  assert.equal(t('nav.focus'), 'التركيز');
});
