/**
 * جدولة «وِردي» — منطق نقي بلا DOM وبلا تخزين، حتى يُختبر مباشرة.
 *
 * الفكرة: الصفحة التي تحفظها تُجدول نفسها للمراجعة بعد يوم، ثم ثلاثة، ثم
 * أسبوعًا، ثم أسبوعين، ثم شهرًا، ثم شهرين، وبعدها كل شهرين. وما لم يُراجَع
 * يبقى مستحقًّا (متأخرًا) ولا يختفي — لأن التأجيل هو أصل النسيان.
 */

export const PAGES = 604; // مصحف المدينة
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
  // A portion is a portion: what was already introduced today counts, so finishing
  // early does not quietly start tomorrow's pages tonight.
  const introduced = state.log[today]?.new.length ?? 0;
  const allowance = Math.max(0, state.pagesPerDay - introduced);
  return {
    newPages: paused ? [] : nextNewPages(state).slice(0, allowance),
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
  const reviewedToday = new Set(next.log[today]?.review ?? []);
  for (const page of reviewPages) {
    const review = next.reviews[page];
    if (!review || reviewedToday.has(page)) continue;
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

/* ── صياغة الأعداد بالعربية ───────────────────────────────────
 * العربية لا تقول «٢ صفحة» ولا «٠ أيام»: للمثنى صيغة، وللجمع صيغتان.
 * القواعد هنا حتى لا تتكرر في كل شاشة برأي مختلف.
 */
export function pagesLabel(count) {
  if (count <= 0) return 'لا صفحات';
  if (count === 1) return 'صفحة واحدة';
  if (count === 2) return 'صفحتان';
  if (count <= 10) return `${count} صفحات`;
  return `${count} صفحة`;
}

export function daysLabel(count) {
  if (count <= 0) return '٠ يوم';
  if (count === 1) return 'يوم واحد';
  if (count === 2) return 'يومان';
  if (count <= 10) return `${count} أيام`;
  return `${count} يومًا`;
}

/** كلمة الوحدة وحدها، للأرقام الكبيرة المعروضة منفصلة. */
export function dayUnit(count) {
  if (count === 1) return 'يوم';
  if (count === 2) return 'يومان';
  if (count <= 10) return 'أيام';
  return 'يومًا';
}

export function reviewsLabel(count) {
  if (count <= 0) return 'لا مراجعات';
  if (count === 1) return 'مراجعة واحدة';
  if (count === 2) return 'مراجعتان';
  if (count <= 10) return `${count} مراجعات`;
  return `${count} مراجعة`;
}

/** بعد فعل («أتممتُ …») يحتاج المثنى النصب: صفحتين لا صفحتان. */
export function pagesVerbLabel(count) {
  if (count <= 0) return 'لا صفحات';
  if (count === 1) return 'صفحة واحدة';
  if (count === 2) return 'صفحتين';
  if (count <= 10) return `${count} صفحات`;
  return `${count} صفحة`;
}

/* ── خريطة المصحف ─────────────────────────────────────────────
 * ٦٠٤ مربّع: كل صفحة في مكانها. الحالة تُحسب هنا حتى تبقى الواجهة عرضًا فقط.
 */
export function mushafMap(state, today) {
  const memorized = new Set(Object.keys(state.memorized).map(Number));
  const due = new Set(dueReviews(state, today));
  const plan = todayPlan(state, today);
  const todayPages = new Set([...plan.newPages, ...plan.reviewPages]);
  const cells = [];
  for (let page = 1; page <= PAGES; page += 1) {
    let status = 'todo';
    if (memorized.has(page)) status = 'done';
    if (due.has(page)) status = 'due';
    if (todayPages.has(page)) status = 'today';
    cells.push({page, status});
  }
  return cells;
}

/**
 * «تعثّرت»: الصفحة تُسجَّل اليوم كما هي، لكن موعدها القادم غدًا لا بعد شهرين.
 * التبكير هو كل الفرق بين خطة تُشبه صاحبها وخطة عمياء.
 */
export function markedStruggle(state, page, today) {
  const next = structuredClone(state);
  if (!(page in next.reviews)) return next;
  next.reviews[page] = {reps: 0, due: addDays(today, 1)};
  return next;
}
