import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_REVIEWS, PAGES, REVIEW_GAPS, addDays, complete, daysBetween, dueReviews, emptyState,
  dayUnit, daysLabel, isDay, mushafMap, nextNewPages, pagesLabel, pagesVerbLabel, reviewsLabel, streak, summary, todayPlan,
} from '../src/plan.mjs';

const plan = (overrides = {}) => emptyState({startPage: 1, pagesPerDay: 2, startDate: '2026-12-01', ...overrides});

test('dates are real dates, and adding days survives months and years', () => {
  assert.equal(isDay('2026-12-10'), true);
  assert.equal(isDay('2026-02-30'), false, 'February never has a 30th');
  assert.equal(isDay('2026-2-3'), false);
  assert.equal(isDay(''), false);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addDays('2024-02-28', 1), '2024-02-29', 'a leap year keeps its extra day');
  assert.equal(daysBetween('2026-12-01', '2026-12-10'), 9);
});

test('the plan knows the mushaf has 604 pages', () => {
  assert.equal(PAGES, 604);
  assert.deepEqual(nextNewPages(plan({pagesPerDay: 5, startPage: 602})), [602, 603, 604], 'nothing is invented past the last page');
});

test('a review ticked twice in one day only moves forward once', () => {
  let state = complete(plan({pagesPerDay: 1}), {newPages: [1]}, '2026-12-01');
  const due = state.reviews[1].due;
  state = complete(state, {reviewPages: [1]}, due);
  const afterOne = state.reviews[1].due;
  state = complete(state, {reviewPages: [1]}, due);
  assert.equal(state.reviews[1].due, afterOne, 'a double tap cannot push the next review further away');
  assert.equal(state.reviews[1].reps, 1);
});

test('new pages follow the direction and never leave the mushaf', () => {
  assert.deepEqual(nextNewPages(plan()), [1, 2]);
  assert.deepEqual(nextNewPages(plan({startPage: 604, direction: 'backward'})), [604, 603]);
  assert.deepEqual(nextNewPages(plan({startPage: 2, direction: 'backward'})), [2, 1]);
  assert.deepEqual(nextNewPages(plan({startPage: 1, direction: 'backward'})), [1], 'the edge stops the plan');
  assert.deepEqual(nextNewPages(plan({startPage: 604})), [604]);
});

test('a page memorised today is not reviewed today, but tomorrow', () => {
  const today = '2026-12-10';
  const after = complete(plan(), {newPages: [1, 2]}, today);
  assert.equal(after.reviews[1].due, '2026-12-11');
  assert.deepEqual(dueReviews(after, today), [], 'nothing is due on the day it is memorised');
  assert.deepEqual(dueReviews(after, '2026-12-11'), [1, 2]);
});

test('each review pushes the next one further: 1, 3, 7, 14, 30, 60, then every 60', () => {
  let state = complete(plan({pagesPerDay: 1}), {newPages: [1]}, '2026-12-01');
  assert.equal(state.reviews[1].due, '2026-12-02');

  const expectations = REVIEW_GAPS.slice(1).map((gap, index) => {
    const day = state.reviews[1].due;
    state = complete(state, {reviewPages: [1]}, day);
    return {day, due: state.reviews[1].due, gap: REVIEW_GAPS[index + 1]};
  });
  for (const {day, due, gap} of expectations) assert.equal(due, addDays(day, gap));

  const lastDay = state.reviews[1].due;
  state = complete(state, {reviewPages: [1]}, lastDay);
  assert.equal(state.reviews[1].due, addDays(lastDay, 60), 'after the last stage it repeats every two months');
  assert.equal(state.reviews[1].reps, REVIEW_GAPS.length);
});

test('a missed review stays due and does not disappear', () => {
  const state = complete(plan({pagesPerDay: 1}), {newPages: [1]}, '2026-12-01');
  assert.deepEqual(dueReviews(state, '2026-12-05'), [1], 'five days late is still a debt');
  const later = todayPlan(state, '2026-12-05');
  assert.deepEqual(later.reviewPages, [1]);
  assert.equal(later.due, 1);
});

test('the oldest debt comes first', () => {
  let state = plan({pagesPerDay: 1});
  state = complete(state, {newPages: [1]}, '2026-12-01');
  state = complete(state, {newPages: [2]}, '2026-12-02');
  assert.deepEqual(dueReviews(state, '2026-12-20'), [1, 2], 'page 1 was due earlier, so it leads');
});

test('a growing backlog pauses new memorisation, and the day stays possible', () => {
  let state = plan({pagesPerDay: 1});
  for (let page = 1; page <= MAX_REVIEWS + 2; page += 1) {
    state = complete(state, {newPages: [page]}, '2026-12-01');
  }
  const plan1 = todayPlan(state, '2026-12-09');
  assert.equal(plan1.due, MAX_REVIEWS + 2);
  assert.deepEqual(plan1.newPages, [], 'nothing new is added while the debt is bigger than a day');
  assert.equal(plan1.paused, true);
  assert.equal(plan1.reviewPages.length, MAX_REVIEWS, 'the day itself is capped');
  assert.equal(plan1.backlog, 2);
});

test('finishing today early does not start tomorrows portion tonight', () => {
  const state = complete(plan({pagesPerDay: 2}), {newPages: [1, 2]}, '2026-12-10');
  const sameDay = todayPlan(state, '2026-12-10');
  assert.deepEqual(sameDay.newPages, [], 'the daily portion is spent');
  const tomorrow = todayPlan(state, '2026-12-11');
  assert.deepEqual(tomorrow.newPages, [3, 4], 'and it opens again the next day');
});

test('a half-finished portion offers exactly what is left', () => {
  const state = complete(plan({pagesPerDay: 3}), {newPages: [1]}, '2026-12-10');
  assert.deepEqual(todayPlan(state, '2026-12-10').newPages, [2, 3]);
});

test('the streak counts consecutive days of work, not consecutive visits', () => {
  let state = plan({pagesPerDay: 1});
  state = complete(state, {newPages: [1]}, '2026-12-01');
  state = complete(state, {newPages: [2]}, '2026-12-02');
  state = complete(state, {newPages: [3]}, '2026-12-04');
  assert.equal(streak(state, '2026-12-02'), 2);
  assert.equal(streak(state, '2026-12-03'), 2, 'an empty today still looks back to yesterday');
  assert.equal(streak(state, '2026-12-04'), 1, 'the gap on the 3rd broke the chain');
  assert.equal(streak(plan(), '2026-12-04'), 0);
});

test('completing never mutates the previous state', () => {
  const before = plan({pagesPerDay: 1});
  const snapshot = JSON.stringify(before);
  const after = complete(before, {newPages: [1]}, '2026-12-10');
  assert.equal(JSON.stringify(before), snapshot);
  assert.notDeepEqual(after, before);
});

test('the summary reports what is done, what is left, and how long it takes', () => {
  const state = complete(plan({pagesPerDay: 2}), {newPages: [1, 2]}, '2026-12-10');
  const report = summary(state, '2026-12-10');
  assert.equal(report.doneNew, 2);
  assert.equal(report.memorized, 2);
  assert.equal(report.remaining, PAGES - 2);
  assert.equal(report.daysLeft, Math.ceil((PAGES - 2) / 2));
  assert.equal(report.streak, 1);
});

test('marking the same day twice does not double-count it', () => {
  let state = complete(plan(), {newPages: [1, 2]}, '2026-12-10');
  state = complete(state, {newPages: [1, 2]}, '2026-12-10');
  assert.equal(state.memorized[1], '2026-12-10');
  assert.deepEqual(state.log['2026-12-10'].new, [1, 2]);
  assert.equal(Object.keys(state.memorized).length, 2);
});

test('plural helpers follow Arabic grammar instead of gluing numbers to nouns', () => {
  assert.equal(pagesLabel(1), 'صفحة واحدة');
  assert.equal(pagesLabel(2), 'صفحتان');
  assert.equal(pagesLabel(5), '5 صفحات');
  assert.equal(pagesLabel(14), '14 صفحة');
  assert.equal(daysLabel(0), '٠ يوم');
  assert.equal(daysLabel(2), 'يومان');
  assert.equal(daysLabel(3), '3 أيام');
  assert.equal(daysLabel(30), '30 يومًا');
  assert.equal(pagesVerbLabel(2), 'صفحتين', 'after a verb the dual takes the accusative');
  assert.equal(pagesVerbLabel(5), '5 صفحات');
  assert.equal(reviewsLabel(1), 'مراجعة واحدة');
  assert.equal(reviewsLabel(2), 'مراجعتان');
});

test('the mushaf map marks memorised, today and overdue pages, and nothing else', () => {
  const base = plan();
  const after = complete(base, {newPages: [1, 2, 3]}, '2026-12-01');

  const sameDay = mushafMap(after, '2026-12-01');
  assert.equal(sameDay.length, 604, 'every page of the mushaf is a square');
  assert.equal(sameDay.filter((cell) => cell.status === 'done').length, 3, 'three pages are green');

  const later = mushafMap(after, '2026-12-09');
  assert.equal(later.filter((cell) => cell.status === 'today').length, 5,
    "the day's two new pages plus its three reviews are marked as today's");
  assert.equal(later.filter((cell) => cell.status === 'todo').length, 599);

  // أكثر من سقف المراجعة اليومي: ما زاد يبقى ظاهرًا كمتأخر لا كأنه غير موجود
  const heavy = complete(plan(), {newPages: Array.from({length: 20}, (_, i) => i + 1)}, '2026-12-01');
  const busy = mushafMap(heavy, '2026-12-09');
  assert.ok(busy.filter((cell) => cell.status === 'due').length > 0, 'overdue pages stay visible');
});
