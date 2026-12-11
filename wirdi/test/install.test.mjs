/**
 * التثبيت: التطبيق لا يأتي من متجر، ففيه زرٌّ يسمّى باسمه عند الناس — «حمّل».
 * إن كان المتصفح يعرض التثبيت نفّذه، وإلا شرح الخطوتين على الجهاز الذي بين يديه.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {JSDOM} from 'jsdom';

async function boot(userAgent, {start = true} = {}) {
  const dom = new JSDOM('<!doctype html><html lang="ar" dir="rtl"><body><div id="app"></div></body></html>', {url: 'http://localhost/'});
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.localStorage = dom.window.localStorage;
  Object.defineProperty(globalThis, 'navigator', {value: {userAgent}, configurable: true});
  await import(`../src/app.mjs?install=${Math.random().toString(36).slice(2)}`);
  const doc = dom.window.document;
  const button = (label) => [...doc.querySelectorAll('button')].find((node) => node.textContent.trim() === label);
  if (start) {
    button('أضبط الخطة بنفسي').click();
    button('2').click();
    button('ابدأ الخطة').click();
  }
  return {dom, doc, button, buttons: (selector) => [...doc.querySelectorAll(selector)]};
}

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';

test('a stranger on the first screen sees the install line without scrolling', async () => {
  const dom = new JSDOM('<!doctype html><html lang="ar" dir="rtl"><body><div id="app"></div></body></html>', {url: 'http://localhost/'});
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.localStorage = dom.window.localStorage;
  Object.defineProperty(globalThis, 'navigator', {value: {userAgent: ANDROID}, configurable: true});
  await import(`../src/app.mjs?install=${Math.random().toString(36).slice(2)}`);
  const doc = dom.window.document;
  assert.equal(doc.querySelectorAll('.install-link').length, 1, 'before any plan is made, above the fold');
  assert.equal(doc.querySelector('.install-link').textContent.trim(), 'أو ثبّته على شاشتك الآن');
});

test('the card carries a download button, because that is the word people look for', async () => {
  const {doc, buttons} = await boot(ANDROID);
  assert.equal(buttons('.install').length, 1, 'the card is shown');
  assert.equal(doc.querySelector('.install-go').textContent.trim(), 'حمّل التطبيق');
  assert.equal(buttons('.install-steps').length, 0, 'no lecture before it is asked for');
});

test('on an iPhone the button gives the two steps Safari never offers', async () => {
  const {doc, button, buttons} = await boot(IPHONE);
  button('حمّل التطبيق').click();
  assert.equal(buttons('.install-steps').length, 1, 'the press is answered');
  assert.match(doc.querySelector('.install-steps').textContent, /إضافة إلى الشاشة الرئيسية/);
});

test('on Android the button gives the menu path, not the iPhone one', async () => {
  const {doc, button} = await boot(ANDROID);
  button('حمّل التطبيق').click();
  assert.match(doc.querySelector('.install-steps').textContent, /⋮/);
});

test('when the browser offers a real install, the button installs instead of explaining', async () => {
  const {dom, buttons, doc} = await boot(ANDROID);
  let asked = 0;
  const event = new dom.window.Event('beforeinstallprompt');
  event.prompt = async () => {
    asked += 1;
  };
  dom.window.dispatchEvent(event);
  doc.querySelector('.install-go').click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(asked, 1, 'the real install prompt is used');
  assert.equal(buttons('.install').length, 0, 'and the card steps aside');
});

test('dismissing the card is remembered, not repeated', async () => {
  const {dom, buttons} = await boot(IPHONE);
  buttons('.install-x')[0].click();
  assert.equal(buttons('.install').length, 0, 'it goes away at once');
  assert.equal(dom.window.localStorage.getItem('wirdi.install'), 'dismissed');
});

test('the first-screen line installs when it can, and explains when it cannot', async () => {
  const {doc} = await boot(IPHONE, {start: false});
  assert.equal(doc.querySelectorAll('.install-steps').length, 0, 'no instructions before they are needed');
  doc.querySelector('.install-link').click();
  assert.match(doc.querySelector('.install-steps').textContent, /إضافة إلى الشاشة الرئيسية/);

  const android = await boot(ANDROID, {start: false});
  let asked = 0;
  const event = new android.dom.window.Event('beforeinstallprompt');
  event.prompt = async () => {
    asked += 1;
  };
  android.dom.window.dispatchEvent(event);
  android.doc.querySelector('.install-link').click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(asked, 1, 'the real prompt is used from the first screen too');
});
