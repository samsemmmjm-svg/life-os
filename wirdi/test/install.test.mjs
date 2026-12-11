/**
 * التثبيت: التطبيق لا يأتي من متجر، فيجب أن يقول للمستخدم كيف يثبّته —
 * مرة واحدة، على قَدْر ما يسمح به جهازه، ثم يصمت إن أخفاه.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {JSDOM} from 'jsdom';

async function boot(userAgent) {
  const dom = new JSDOM('<!doctype html><html lang="ar" dir="rtl"><body><div id="app"></div></body></html>', {url: 'http://localhost/'});
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.localStorage = dom.window.localStorage;
  Object.defineProperty(globalThis, 'navigator', {value: {userAgent}, configurable: true});
  await import(`../src/app.mjs?install=${Math.random().toString(36).slice(2)}`);
  const doc = dom.window.document;
  const button = (label) => [...doc.querySelectorAll('button')].find((node) => node.textContent.trim() === label);
  button('2').click();
  button('ابدأ الخطة').click();
  return {dom, doc, button, buttons: (selector) => [...doc.querySelectorAll(selector)]};
}

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';

test('on an iPhone the app says where the button is, since Safari asks nobody', async () => {
  const {doc, buttons} = await boot(IPHONE);
  assert.equal(buttons('.install').length, 1, 'the card is shown');
  assert.match(doc.querySelector('.install-note').textContent, /إضافة إلى الشاشة الرئيسية/);
  assert.equal(buttons('.install-go').length, 0, 'no install button where there is no prompt');
});

test('a browser that offers no install prompt and is not iOS stays clean', async () => {
  const {buttons} = await boot(ANDROID);
  assert.equal(buttons('.install').length, 0, 'nothing is promised that cannot be delivered');
});

test('when the browser offers to install, the card offers the button and uses it', async () => {
  const {dom, buttons, doc} = await boot(ANDROID);
  let asked = 0;
  const event = new dom.window.Event('beforeinstallprompt');
  event.prompt = async () => {
    asked += 1;
  };
  dom.window.dispatchEvent(event);
  assert.equal(buttons('.install').length, 1, 'the browser hint surfaces the card');
  assert.match(doc.querySelector('.install-note').textContent, /بلا متجر/);
  buttons('.install-go')[0].click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(asked, 1, 'the card asks the browser, it does not instruct the user');
  assert.equal(buttons('.install').length, 0, 'and it does not nag after the ask');
});

test('dismissing the card is remembered, not repeated', async () => {
  const {dom, buttons} = await boot(IPHONE);
  buttons('.install-x')[0].click();
  assert.equal(buttons('.install').length, 0, 'it goes away at once');
  assert.equal(dom.window.localStorage.getItem('wirdi.install'), 'dismissed');
});
