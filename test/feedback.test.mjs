import assert from 'node:assert/strict';
import test from 'node:test';

// src/feedback.ts is dependency-free so Node can import it directly when type
// stripping is available (>=22.18); older runtimes skip instead of failing.
const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';

// English and French live in their own chunks now; load them before asserting
// their wording (the app does the same through ensureLocale).
const loadLocales = async () => {
  const {ensureLocale} = await import('../src/i18n/index.ts');
  for (const locale of ['en', 'fr']) await ensureLocale(locale);
};

test('notice queue keeps the newest two and de-duplicates by id', {skip}, async () => {
  const {addNotice, dropNotice, noticeLimit} = await import('../src/feedback.ts');
  const first = {id: '1', tone: 'success', text: 'أ'};
  const second = {id: '2', tone: 'error', text: 'ب'};
  const third = {id: '3', tone: 'success', text: 'ج'};

  assert.equal(noticeLimit, 2);
  assert.deepEqual(addNotice([], first).map((item) => item.id), ['1']);
  const two = addNotice(addNotice([], first), second);
  assert.deepEqual(two.map((item) => item.id), ['2', '1']);
  assert.deepEqual(addNotice(two, third).map((item) => item.id), ['3', '2']);
  assert.deepEqual(addNotice(two, second).map((item) => item.id), ['2', '1']);
  assert.deepEqual(dropNotice(two, '2').map((item) => item.id), ['1']);
  assert.deepEqual(dropNotice(two, 'missing'), two);
});

test('error text keeps server wording and localises the fallback', {skip}, async () => {
  const {errorText, retryText} = await import('../src/feedback.ts');
  await loadLocales();

  // The API answers in the UI language, so its message always wins.
  assert.equal(errorText({message: 'رمز الدخول غير صحيح.', status: 401}, 'error.save', 'ar'), 'رمز الدخول غير صحيح.');
  assert.equal(errorText(new Error('Incorrect passcode.'), 'error.save', 'en'), 'Incorrect passcode.');
  assert.match(errorText({message: 'Too many failed attempts. Wait 42 seconds.'}, 'error.save', 'en'), /42/);

  assert.equal(errorText({message: '   '}, 'error.save', 'ar'), 'تعذّر حفظ التغيير. حاول مرة أخرى.');
  assert.equal(errorText(null, 'error.save', 'en'), 'The change could not be saved. Try again.');
  assert.equal(errorText(undefined, 'error.generic', 'fr'), 'La requête n’a pas pu aboutir. Réessayez.');

  // Throttling without a server message still explains the wait.
  assert.equal(errorText({status: 429, retryAfter: 42}, 'error.save', 'en'), retryText(42, 'en'));
  assert.match(errorText({status: 429, retryAfter: 42}, 'error.save', 'fr'), /42/);
  assert.match(errorText({status: 429, retryAfter: '9'}, 'error.save', 'en'), /9/);
  assert.match(errorText({status: 429}, 'error.save', 'en'), /Too many attempts/u);
  assert.match(errorText({status: 429}, 'error.save', 'fr'), /Trop de tentatives/u);
});

test('success wording stays consistent per entity, action and language', {skip}, async () => {
  const {savedText, taskToggleText, habitToggleText} = await import('../src/feedback.ts');
  await loadLocales();

  assert.equal(savedText('task', 'created', 'ar'), 'أُضيفت المهمة.');
  assert.equal(savedText('task', 'updated', 'ar'), 'حُدّثت المهمة.');
  assert.equal(savedText('task', 'deleted', 'ar'), 'حُذفت المهمة.');
  assert.equal(savedText('note', 'created', 'ar'), 'أُضيفت الملاحظة.');
  assert.equal(savedText('habit', 'deleted', 'ar'), 'حُذفت العادة.');
  assert.equal(savedText('session', 'created', 'ar'), 'حُفظت الجلسة.');
  assert.equal(savedText('session', 'deleted', 'ar'), 'حُذفت الجلسة.');
  assert.equal(savedText('settings', 'updated', 'ar'), 'حُفظت الإعدادات.');

  assert.equal(savedText('task', 'created', 'en'), 'Task added.');
  assert.equal(savedText('session', 'deleted', 'fr'), 'Session supprimée.');
  assert.equal(savedText('settings', 'updated', 'fr'), 'Réglages enregistrés.');

  assert.equal(taskToggleText(true, 'ar'), 'أُنجزت المهمة.');
  assert.equal(taskToggleText(false, 'ar'), 'أُعيدت المهمة إلى قائمتها.');
  assert.equal(habitToggleText(true, 'ar'), 'سُجّلت العادة لليوم.');
  assert.equal(habitToggleText(false, 'ar'), 'أُلغي تسجيل العادة.');
  assert.equal(taskToggleText(true, 'en'), 'Task completed.');
  assert.equal(habitToggleText(false, 'fr'), 'Validation de l’habitude annulée.');
});
