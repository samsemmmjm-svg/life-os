/**
 * تشغيل الواجهة فعليًا: نبني DOM حقيقيًا (jsdom)، نضغط الأزرار كما يضغطها إنسان،
 * ونفحص ما يُحفظ. هذا ما يغطّي «هل الشاشة تعمل؟» — ويبقى المظهر البصري للعين.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {JSDOM} from 'jsdom';

async function boot(seed, {open = true} = {}) {
  const dom = new JSDOM('<!doctype html><html lang="ar" dir="rtl"><body><div id="app"></div></body></html>', {url: 'http://localhost/'});
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.localStorage = dom.window.localStorage;
  if (seed) dom.window.localStorage.setItem('wirdi.v1', seed);
  // اسم وحدة مختلف كل مرة: تحميل نظيف للملف بلا حالة عالقة بين الاختبارات
  await import(`../src/app.mjs?boot=${Math.random().toString(36).slice(2)}`);
  const doc = dom.window.document;
  const button = (label) => [...doc.querySelectorAll('button')].find((node) => node.textContent.trim() === label);
  // الشاشة الأولى صارت قرارًا واحدًا؛ الاختبارات القديمة تفتح التفاصيل صراحةً.
  if (open) button('أضبط الخطة بنفسي')?.click();
  const buttons = (selector) => [...doc.querySelectorAll(selector)];
  const saved = () => {
    const raw = dom.window.localStorage.getItem('wirdi.v1');
    return raw ? JSON.parse(raw) : null;
  };
  return {dom, doc, button, buttons, saved};
}

/** يمشي جلسة اليوم كما يمشيها إنسان: «تمّت» لكل صفحة، ثم حفظ. */
function finishesTheDay(button, buttons, results = []) {
  if (!buttons('.session-card').length) {
    const start = buttons('.primary').find((node) => node.textContent.includes('ابدأ جلسة اليوم'));
    assert.ok(start, 'the day starts with a guided session');
    start.click();
  }
  let guard = 0;
  while (buttons('.session-card').length && guard < 30) {
    const result = results[guard] ?? 'done';
    const label = result === 'struggle' ? 'تعثّرت' : 'تمّت';
    const action = buttons('button').find((node) => node.textContent.trim() === label);
    assert.ok(action, 'the session offers ' + label);
    action.click();
    guard += 1;
  }
  assert.ok(guard > 0, 'the session had at least one page');
  buttons('.primary').find((node) => node.textContent.includes('حفظ وإغلاق')).click();
}

test('the first screen asks the two questions that matter and starts a plan', async () => {
  const {doc, button, buttons, saved} = await boot();
  assert.equal(doc.querySelector('h1').textContent, 'وِردي');
  assert.ok(buttons('.chip').length >= 7, 'a page count for every taste');
  assert.ok(doc.body.textContent.includes('لا حساب'));

  button('2').click();
  button('ابدأ الخطة').click();
  assert.equal(saved().pagesPerDay, 2, 'the choice is persisted');
  assert.equal(doc.querySelector('h1').textContent, 'وردك اليوم');
});

test('a page outside the mushaf is refused with a readable reason', async () => {
  const {doc, button, saved} = await boot();
  const input = doc.querySelector('input');
  input.value = '700';
  input.dispatchEvent(new doc.defaultView.Event('input', {bubbles: true}));
  button('ابدأ الخطة').click();
  assert.equal(saved(), null, 'nothing is created from a plan that cannot exist');
  assert.match(doc.querySelector('.warn').textContent, /1 و604/);
});

test('the day is a guided session: one page, two verdicts, then it is saved', async () => {
  const {doc, button, buttons, saved} = await boot();
  button('2').click();
  button('ابدأ الخطة').click();
  assert.equal(buttons('.page-chip.is-on').length, 2, 'both pages start selected');
  const action = buttons('.primary').find((node) => node.textContent.includes('ابدأ جلسة اليوم'));
  assert.equal(action.disabled, false);
  action.click();
  assert.equal(buttons('.session-card').length, 1, 'the session shows one page at a time');
  assert.ok(button('تمّت') && button('تعثّرت'), 'two verdicts, no form');
  assert.match(doc.querySelector('.session-count').textContent, /1 من 2/, 'the step is counted');

  finishesTheDay(button, buttons);
  const plan = saved();
  assert.deepEqual(Object.keys(plan.memorized).map(Number), [1, 2]);
  assert.ok(doc.querySelector('.toast'), 'the app confirms what happened');
});

test('undo puts the day back the way it was', async () => {
  const {doc, button, buttons, saved} = await boot();
  button('2').click();
  button('ابدأ الخطة').click();
  finishesTheDay(button, buttons);
  assert.equal(Object.keys(saved().memorized).length, 2);

  button('تراجع').click();
  assert.deepEqual(saved().memorized, {}, 'the mistaken tap is reversible');
});

test('clearing every page disables the action instead of silently re-selecting', async () => {
  const {doc, button, buttons} = await boot();
  button('2').click();
  button('ابدأ الخطة').click();
  for (const chip of buttons('.page-chip')) chip.click();
  assert.equal(buttons('.page-chip.is-on').length, 0, 'a cleared day stays cleared');
  const action = buttons('.primary').find((node) => node.textContent.includes('لم تختر'));
  assert.ok(action, 'the button says there is nothing to do');
  assert.equal(action.disabled, true);
});

test('the three tabs all render, and progress reflects what was done', async () => {
  const {doc, button, buttons} = await boot();
  button('1').click();
  button('ابدأ الخطة').click();
  finishesTheDay(button, buttons);

  button('التقدّم').click();
  const text = doc.body.textContent;
  assert.match(text, /٪/, 'a percentage of the mushaf');
  assert.match(text, /محفوظة/);
  assert.equal(buttons('.heat-col').length, 14, 'two weeks of history');

  button('الإعدادات').click();
  assert.ok(doc.body.textContent.includes('نسختك الاحتياطية'));
  assert.ok(buttons('.danger').length === 1);
});

test('a stored plan is restored on the next visit, not rebuilt from scratch', async () => {
  const first = await boot();
  first.button('2').click();
  first.button('ابدأ الخطة').click();
  finishesTheDay(first.button, first.buttons);
  const raw = first.dom.window.localStorage.getItem('wirdi.v1');
  assert.ok(raw, 'the day was written to storage');

  const again = await boot(raw);
  assert.ok(again.doc.body.textContent.includes('وردك اليوم'), 'the app opens on the plan, not the wizard');
  assert.match(again.doc.body.textContent, /أتممت ورد اليوم/, 'and remembers what was done today');
});

test('Arabic reads correctly: no «2 صفحة» and no zero-day streak badge', async () => {
  const {doc, button} = await boot();
  assert.ok(!doc.body.textContent.includes('0 أيام'), 'no streak badge before there is a streak');
  button('2').click();
  button('ابدأ الخطة').click();
  const text = doc.body.textContent;
  assert.ok(text.includes('صفحتان'), 'the dual form is used for two pages');
  assert.ok(!/\b2 صفحة\b/.test(text), 'not the broken masculine plural');
  assert.ok(text.includes('ابدأ جلسة اليوم'), 'the day starts with one clear action');
});

test('the progress screen draws all 604 mushaf pages, coloured by state', async () => {
  const {doc, button, buttons} = await boot();
  button('2').click();
  button('ابدأ الخطة').click();
  finishesTheDay(button, buttons);
  button('التقدّم').click();
  const cells = buttons('.map .cell');
  assert.equal(cells.length, 604, 'every page has a square');
  assert.equal(buttons('.cell.is-done').length, 2, 'two pages were memorised');
  assert.match(cells[0].getAttribute('title'), /صفحة 1/);
});

test('struggling on a page brings it back tomorrow, not in two months', async () => {
  const {button, buttons, saved} = await boot();
  button('1').click();
  button('ابدأ الخطة').click();
  finishesTheDay(button, buttons, ['struggle']);
  const plan = saved();
  assert.deepEqual(Object.keys(plan.memorized).map(Number), [1], 'the page still counts as memorised today');
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const key = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
  assert.equal(plan.reviews['1'].due, key, 'but its next review is tomorrow');
});


test('a stranger sees one button, not a form', async () => {
  const {doc, buttons} = await boot(null, {open: false});
  assert.equal(doc.querySelector('.start-now').textContent.trim(), 'ابدأ الآن', 'one decision, named plainly');
  assert.equal(buttons('.chip').length, 0, 'no chips to weigh before the first step');
  assert.equal(doc.querySelectorAll('input').length, 0, 'and no page number to know');
});

test('one press starts a plan a beginner can live with', async () => {
  const {doc, saved} = await boot(null, {open: false});
  doc.querySelector('.start-now').click();
  assert.equal(saved().pagesPerDay, 2, 'two pages a day');
  assert.equal(saved().startPage, 1, 'from the first page');
  assert.equal(doc.querySelector('h1').textContent, 'وردك اليوم', 'and it goes straight to the day');
});

test('whoever wants the details asks for them, and the simple way steps aside', async () => {
  const {doc, buttons} = await boot(null, {open: false});
  buttons('.setup-more')[0].click();
  assert.ok(buttons('.chip').length >= 7, 'the choices appear');
  assert.equal(doc.querySelectorAll('.start-now').length, 0, 'no two primary buttons arguing');
  buttons('.setup-more')[0].click();
  assert.equal(buttons('.chip').length, 0, 'and they fold away again');
});
