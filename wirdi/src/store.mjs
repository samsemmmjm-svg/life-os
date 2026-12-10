/**
 * تخزين «وِردي»: localStorage فقط، بلا حساب وبلا شبكة.
 * كل ما يدخل من الخارج (ملف مستورد أو تخزين قديم) يُنظَّف قبل استخدامه.
 */

import {PAGES, isDay} from './plan.mjs';

export const KEY = 'wirdi.v1';

const store = () => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

const clampPage = (value, fallback = 1) => (Number.isInteger(value) && value >= 1 && value <= PAGES ? value : fallback);
const clampPerDay = (value, fallback = 1) => (Number.isInteger(value) && value >= 1 && value <= 20 ? value : fallback);

/** يعيد حالة صالحة دائمًا، أو null إن لم يكن في المُدخل ما يكفي لبناء خطة. */
export function sanitize(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const startPage = clampPage(input.startPage);
  const startDate = isDay(input.startDate) ? input.startDate : null;
  if (!startDate) return null;
  const state = {
    version: 1,
    startPage,
    pagesPerDay: clampPerDay(input.pagesPerDay),
    direction: input.direction === 'backward' ? 'backward' : 'forward',
    startDate,
    cursor: clampPage(input.cursor, startPage),
    memorized: {},
    reviews: {},
    log: {},
  };
  if (input.memorized && typeof input.memorized === 'object') {
    for (const [key, day] of Object.entries(input.memorized)) {
      const page = Number(key);
      if (Number.isInteger(page) && page >= 1 && page <= PAGES && isDay(day)) state.memorized[page] = day;
    }
  }
  if (input.reviews && typeof input.reviews === 'object') {
    for (const [key, review] of Object.entries(input.reviews)) {
      const page = Number(key);
      if (!Number.isInteger(page) || page < 1 || page > PAGES) continue;
      if (!review || typeof review !== 'object' || !isDay(review.due)) continue;
      const reps = Number.isInteger(review.reps) && review.reps >= 0 && review.reps <= 200 ? review.reps : 0;
      state.reviews[page] = {due: review.due, reps};
    }
  }
  if (input.log && typeof input.log === 'object') {
    for (const [day, entry] of Object.entries(input.log)) {
      if (!isDay(day) || !entry || typeof entry !== 'object') continue;
      const pages = (list) => (Array.isArray(list) ? list.filter((page) => Number.isInteger(page) && page >= 1 && page <= PAGES) : []);
      const newPages = pages(entry.new);
      const reviewPages = pages(entry.review);
      if (newPages.length || reviewPages.length) state.log[day] = {new: newPages, review: reviewPages};
    }
  }
  return state;
}

export function load(storage = store()) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(KEY);
    return raw ? sanitize(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function save(state, storage = store()) {
  if (!storage) return false;
  try {
    storage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clear(storage = store()) {
  try {
    storage?.removeItem(KEY);
  } catch {
    // التخزين مغلق: لا شيء نخسره في الذاكرة
  }
}

/** نسخة قابلة للتنزيل — ملف واحد يفتح في أي متصفح آخر. */
export function exportText(state) {
  return JSON.stringify({app: 'wirdi', exportedAt: new Date().toISOString(), state}, null, 2);
}

/** يستورد ما أنتجته exportText، أو أي حالة عارية، ويرفض غير الصالح بوضوح. */
export function importText(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('الملف ليس نسخة احتياطية صالحة.');
  }
  const state = sanitize(parsed?.state ?? parsed);
  if (!state) throw new Error('الملف لا يحتوي خطة حفظ يمكن قراءتها.');
  return state;
}
