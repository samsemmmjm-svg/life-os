/**
 * جدولة «وِردي» — منطق نقي بلا DOM وبلا تخزين، حتى يُختبر مباشرة.
 *
 * الفكرة: الصفحة التي تحفظها تُجدول نفسها للمراجعة بعد يوم، ثم ثلاثة، ثم
 * أسبوعًا، ثم أسبوعين، ثم شهرًا، ثم شهرين، وبعدها كل شهرين. وما لم يُراجَع
 * يبقى مستحقًّا (متأخرًا) ولا يختفي — لأن التأجيل هو أصل النسيان.
 */

export const PAGES = 604; // مصحف المدينة
export const PAGES_PER_JUZ = 20;
export const REVIEW_GAPS = [1, 3, 7, 14, 30, 60];
export const REPEAT_GAP = 60; // بعد آخر مرحلة: كل شهرين، دائمًا
export const MAX_REVIEWS = 12; // سقف المراجعة في اليوم الواحد

const dayPattern = /^(\d{4})-(\d{2})-(\d{2})$/u;
const pad = (value) => String(value).padStart(2, '0');

export function isDay(value) {
  const match = dayPattern.exec(typeof value === 'string' ? value : '');
  if (!match) return false;
  const [year, month, date] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const probe = new Date(Date.UTC(year, month - 1, date));
  return probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === date;
}

export function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(day, days) {
  const [year, month, date] = day.split('-').map(Number);
  const moved = new Date(Date.UTC(year, month - 1, date + days));
  return `${moved.getUTCFullYear()}-${pad(moved.getUTCMonth() + 1)}-${pad(moved.getUTCDate())}`;
}

export function daysBetween(from, to) {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

export const inRange = (page) => Number.isInteger(page) && page >= 1 && page <= PAGES;
export const juzOf = (page) => Math.min(30, Math.max(1, Math.ceil(page / PAGES_PER_JUZ)));

export function emptyState({startPage = 1, pagesPerDay = 1, direction = 'forward', startDate}) {
  return {
    version: 1,
    startPage,
    pagesPerDay,
    direction: direction === 'backward' ? 'backward' : 'forward',
    startDate,
    cursor: startPage,
    memorized: {},
    reviews: {},
    log: {},
  };
}

/** الصفحات الجديدة التالية، بلا تجاوز حدود المصحف وبلا إعادة صفحة محفوظة. */
export function nextNewPages(state) {
  const pages = [];
  for (let step = 0; step < state.pagesPerDay; step += 1) {
    const page = state.direction === 'backward' ? state.cursor - step : state.cursor + step;
    if (inRange(page) && !(page in state.memorized)) pages.push(page);
  }
  return pages;
}

/** كل مراجعة مستحقّة اليوم أو متأخرة، الأقدم أولًا. */
export function dueReviews(state, today) {
  return Object.entries(state.reviews)
    .filter(([, review]) => review.due <= today)
    .sort(([, a], [, b]) => a.due.localeCompare(b.due) || a.reps - b.reps)
    .map(([page]) => Number(page));
}

/**
 * خطة اليوم: الجديد يتوقّف حين يتراكم المتأخر، حتى لا يتحوّل الحفظ إلى
 * بناء على أساس مائل. المراجعة نفسها مسقوفة كي يبقى اليوم ممكنًا.
 */
export function todayPlan(state, today) {
  const due = dueReviews(state, today);
  const paused = due.length > MAX_REVIEWS;
  return {
    newPages: paused ? [] : nextNewPages(state),
    reviewPages: due.slice(0, MAX_REVIEWS),
    backlog: Math.max(0, due.length - MAX_REVIEWS),
    due: due.length,
    paused,
    memorized: Object.keys(state.memorized).length,
    streak: streak(state, today),
  };
}

/** يعلّم صفحات اليوم منجزًا ويجدول مراجعتها. يُعيد حالة جديدة بلا تعديل الأصل. */
export function complete(state, {newPages = [], reviewPages = []}, today) {
  const next = structuredClone(state);
  for (const page of newPages) {
    if (!inRange(page) || page in next.memorized) continue;
    next.memorized[page] = today;
    next.reviews[page] = {due: addDays(today, REVIEW_GAPS[0]), reps: 0};
    next.cursor = state.direction === 'backward' ? Math.min(next.cursor, page - 1) : Math.max(next.cursor, page + 1);
  }
  for (const page of reviewPages) {
    const review = next.reviews[page];
    if (!review) continue;
    const reps = review.reps + 1;
    next.reviews[page] = {reps, due: addDays(today, REVIEW_GAPS[reps] ?? REPEAT_GAP)};
  }
  const entry = next.log[today] ?? {new: [], review: []};
  next.log[today] = {
    new: [...new Set([...entry.new, ...newPages.filter(inRange)])].sort((a, b) => a - b),
    review: [...new Set([...entry.review, ...reviewPages])].sort((a, b) => a - b),
  };
  return next;
}

/** أيام متتابعة فيها إنجاز، من اليوم أو من أمس، بالوراء. */
export function streak(state, today) {
  let day = dayKeyHasWork(state, today) ? today : addDays(today, -1);
  let count = 0;
  while (dayKeyHasWork(state, day)) {
    count += 1;
    day = addDays(day, -1);
  }
  return count;
}

const dayKeyHasWork = (state, day) => {
  const entry = state.log[day];
  return Boolean(entry && (entry.new.length || entry.review.length));
};

/** ملخّص للعرض: ما أنجزته اليوم وما بقي في الخطة. */
export function summary(state, today) {
  const done = state.log[today] ?? {new: [], review: []};
  const memorized = Object.keys(state.memorized).length;
  return {
    doneNew: done.new.length,
    doneReview: done.review.length,
    memorized,
    remaining: PAGES - memorized,
    daysLeft: state.pagesPerDay > 0 ? Math.ceil((PAGES - memorized) / state.pagesPerDay) : 0,
    streak: streak(state, today),
  };
}
