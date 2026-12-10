import assert from 'node:assert/strict';
import test from 'node:test';

// src/feedback.ts is dependency-free so Node can import it directly when type
// stripping is available (>=22.18); older runtimes skip instead of failing.
const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';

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

test('error text keeps server wording and explains throttling', {skip}, async () => {
  const {errorText, retryText} = await import('../src/feedback.ts');

  assert.equal(errorText({message: 'رمز الدخول غير صحيح.', status: 401}), 'رمز الدخول غير صحيح.');
  assert.equal(errorText(new Error('انقطع الاتصال')), 'انقطع الاتصال');
  assert.equal(errorText({message: '   '}, 'بديل'), 'بديل');
  assert.equal(errorText(null, 'بديل'), 'بديل');
  assert.equal(errorText(undefined, 'بديل'), 'بديل');

  assert.equal(errorText({message: 'محاولات كثيرة', status: 429, retryAfter: 42}), retryText(42));
  assert.match(retryText(42), /٤٢|42/u);
  assert.match(retryText(0), /١|1/u);
  assert.match(errorText({status: 429, retryAfter: 0}), /انتظر/u);
  assert.match(errorText({status: 429, retryAfter: '9'}), /٩|9/u);
});

test('success wording stays consistent per entity and action', {skip}, async () => {
  const {savedText, taskToggleText, habitToggleText} = await import('../src/feedback.ts');

  assert.equal(savedText('task', 'created'), 'أُضيفت المهمة.');
  assert.equal(savedText('task', 'updated'), 'حُدّثت المهمة.');
  assert.equal(savedText('task', 'deleted'), 'حُذفت المهمة.');
  assert.equal(savedText('note', 'created'), 'أُضيفت الملاحظة.');
  assert.equal(savedText('habit', 'deleted'), 'حُذفت العادة.');
  assert.equal(savedText('session', 'created'), 'حُفظت الجلسة.');
  assert.equal(savedText('session', 'deleted'), 'حُذفت الجلسة.');
  assert.equal(savedText('settings', 'updated'), 'حُفظت الإعدادات.');

  assert.equal(taskToggleText(true), 'أُنجزت المهمة.');
  assert.equal(taskToggleText(false), 'أُعيدت المهمة إلى قائمتها.');
  assert.equal(habitToggleText(true), 'سُجّلت العادة لليوم.');
  assert.equal(habitToggleText(false), 'أُلغي تسجيل العادة.');
});
