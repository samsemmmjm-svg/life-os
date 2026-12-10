import assert from 'node:assert/strict';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';
const arabic = /[\u0600-\u06FF]/u;
const placeholder = /\{(\w+)\}/gu;

const placeholders = (value) => [...new Set([...value.matchAll(placeholder)].map((match) => match[1]))].sort();

test('every key exists in the three languages with the same placeholders', {skip}, async () => {
  const {dictionaries, ensureLocale, locales, localeKeys} = await import('../src/i18n/index.ts');
  const source = (await import('../src/i18n/ar.ts')).ar;
  const keys = Object.keys(source).sort();
  for (const locale of locales) await ensureLocale(locale);

  assert.deepEqual(localeKeys.slice().sort(), keys, 'localeKeys must mirror the Arabic dictionary');
  assert.equal(new Set(keys).size, keys.length, 'duplicate key in ar.ts');

  for (const locale of locales) {
    const dictionary = dictionaries[locale];
    assert.deepEqual(Object.keys(dictionary).sort(), keys, `${locale} must contain exactly the Arabic keys`);
    for (const key of keys) {
      const value = dictionary[key];
      assert.equal(typeof value, 'string', `${locale}:${key} must be a string`);
      assert.ok(value.trim().length > 0, `${locale}:${key} is empty`);
      assert.deepEqual(placeholders(value), placeholders(source[key]), `${locale}:${key} placeholders differ`);
    }
  }
});

test('English and French never fall back to Arabic text', {skip}, async () => {
  const {dictionaries, ensureLocale} = await import('../src/i18n/index.ts');
  for (const locale of ['en', 'fr']) await ensureLocale(locale);
  for (const locale of ['en', 'fr']) {
    for (const [key, value] of Object.entries(dictionaries[locale])) {
      assert.doesNotMatch(value, arabic, `${locale}:${key} still contains Arabic`);
    }
  }
  // The Arabic dictionary is Arabic on purpose.
  const arabicValues = Object.values(dictionaries.ar).filter((value) => arabic.test(value));
  assert.ok(arabicValues.length > 200, 'the Arabic dictionary should stay the product default');
});

test('translation fills placeholders and keeps unknown tokens', {skip}, async () => {
  const {dictionaries, ensureLocale, fill, translate} = await import('../src/i18n/index.ts');
  await ensureLocale('en');
  await ensureLocale('fr');

  assert.equal(translate('en', 'saved.task.created'), 'Task added.');
  assert.equal(translate('fr', 'saved.settings.updated'), 'Réglages enregistrés.');
  assert.match(translate('ar', 'dash.remaining', {count: 3}), /3/u);
  assert.match(translate('en', 'tasks.editAria', {title: 'Plan'}), /Plan/u);
  assert.equal(fill('{a} and {b}', {a: 1, b: 2}), '1 and 2');
  assert.equal(fill('{a} and {missing}', {a: 1}), '1 and {missing}');
  assert.equal(fill('no tokens', {a: 1}), 'no tokens');
  assert.equal(translate('en', 'dash.remaining'), dictionaries.en['dash.remaining']);
});

test('locale helpers cover direction, validation and the current locale', {skip}, async () => {
  const {dirOf, ensureLocale, isLocale, getLocale, localeNames, locales, setLocale, storedLocale, t} = await import('../src/i18n/index.ts');

  assert.deepEqual(locales, ['ar', 'en', 'fr']);
  assert.equal(dirOf('ar'), 'rtl');
  assert.equal(dirOf('en'), 'ltr');
  assert.equal(dirOf('fr'), 'ltr');
  assert.equal(isLocale('ar'), true);
  assert.equal(isLocale('fr-CA'), false);
  assert.equal(isLocale(null), false);
  assert.equal(localeNames.fr, 'Français');

  // No localStorage in Node: Arabic is the safe default and nothing throws.
  assert.equal(storedLocale(), 'ar');
  assert.equal(getLocale(), 'ar');
  assert.equal(t('nav.focus'), 'التركيز');

  await ensureLocale('fr');
  setLocale('fr');
  assert.equal(getLocale(), 'fr');
  assert.equal(t('nav.focus'), 'Concentration');
  setLocale('ar');
  assert.equal(t('nav.focus'), 'التركيز');
});

test('no Arabic literals stay in the UI code outside the dictionaries', () => {
  const root = new URL('../src/', import.meta.url).pathname;
  const offenders = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) {
        if (entry === 'i18n') continue;
        walk(path);
        continue;
      }
      if (!/\.(ts|tsx)$/u.test(entry)) continue;
      readFileSync(path, 'utf8').split('\n').forEach((line, index) => {
        if (!arabic.test(line)) return;
        // Regex character classes are allowed: they exist to handle Arabic input.
        if (/\/\[[^\]]*\]\//u.test(line) || /\/\[\u0600/u.test(line)) return;
        offenders.push(`${path.replace(root, '')}:${index + 1}: ${line.trim().slice(0, 80)}`);
      });
    }
  };
  walk(root);
  assert.deepEqual(offenders, [], 'move these strings into src/i18n/*.ts');
});
