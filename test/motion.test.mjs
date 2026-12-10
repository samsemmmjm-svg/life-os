import assert from 'node:assert/strict';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';
const ORDER = ['home', 'tasks', 'notes', 'habits', 'focus', 'stats'];

test('page transitions know which way the user moved', {skip}, async () => {
  const {navShift} = await import('../src/motion.ts');

  assert.equal(navShift('home', 'tasks', ORDER), 'end', 'moving forward slides from the left in RTL');
  assert.equal(navShift('stats', 'home', ORDER), 'start', 'moving back slides from the right');
  assert.equal(navShift('tasks', 'tasks', ORDER), 'none', 'no shift when the page is unchanged');
  assert.equal(navShift('home', 'missing', ORDER), 'none', 'unknown pages never animate');
  assert.equal(navShift('home', 'tasks', []), 'none', 'an empty order is safe');
});

test('card entrances are short and capped so long pages never crawl', {skip}, async () => {
  const {staggerDelay} = await import('../src/motion.ts');

  assert.deepEqual([0, 1, 2, 3].map((i) => staggerDelay(i)), [0, 45, 90, 135]);
  assert.equal(staggerDelay(5), 225);
  assert.equal(staggerDelay(9), 225, 'the sixth card and beyond share the last delay');
  assert.equal(staggerDelay(-3), 0, 'negative indexes are clamped');
  assert.equal(staggerDelay(2, 30, 3), 60, 'step and cap are configurable');
});

test('only every seventh day of a streak is celebrated', {skip}, async () => {
  const {isStreakMilestone} = await import('../src/motion.ts');

  for (const streak of [7, 14, 21, 70]) assert.equal(isStreakMilestone(streak), true, `day ${streak}`);
  for (const streak of [0, 1, 6, 8, 13, 15]) assert.equal(isStreakMilestone(streak), false, `day ${streak}`);
  assert.equal(isStreakMilestone(Number.NaN), false);
  assert.equal(isStreakMilestone(-7), false);
});

test('the page wrapper emits the classes the stylesheet targets', async () => {
  const {readFileSync} = await import('node:fs');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

  assert.match(app, /page-enter\$\{enterShift === 'none' \? '' : ` from-\$\{enterShift\}`\}/, 'the shift is prefixed, and dropped when there is none');
  assert.match(css, /\.page-enter\.from-start \{ animation-name: page-in-start; \}/);
  assert.match(css, /\.page-enter\.from-end \{ animation-name: page-in-end; \}/);
});

test('every new motion is switched off for reduced motion', async () => {
  const {readFileSync} = await import('node:fs');
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));

  for (const selector of ['.page-enter > .content-stack > *', '.dial.is-running svg', '.habit-card.is-milestone', '.check-button::after', '.day-button::after']) {
    assert.ok(block.includes(selector), `${selector} must be silenced`);
  }
  assert.match(block, /animation: none;/, 'the reduced-motion block kills animations outright');
});
