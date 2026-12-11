/**
 * جلسة اليوم — آلة حالة صغيرة، بلا DOM وبلا تخزين.
 *
 * الفكرة: الورد ليس قائمة تختار منها، بل خطوات تمشي فيها. المراجعة أولًا لأنها
 * الأقدم والأولى بالتعب، ثم الجديد. و«تعثّرت» ليست فشلًا: تعني أن الصفحة تعود
 * غدًا بدل أن تنتظر شهرين.
 */

export function startSession({newPages = [], reviewPages = []} = {}) {
  const queue = [
    ...reviewPages.map((page) => ({page, kind: 'review'})),
    ...newPages.map((page) => ({page, kind: 'new'})),
  ];
  return {queue, index: 0, results: {}};
}

export const currentStep = (session) => session.queue[session.index] ?? null;

export const stepCount = (session) => ({index: session.index, total: session.queue.length});

/** result: 'done' أو 'struggle' */
export function decide(session, result) {
  const step = currentStep(session);
  if (!step) return session;
  return {
    queue: session.queue,
    index: session.index + 1,
    results: {...session.results, [step.page]: result},
  };
}

export function summarize(session) {
  const done = [];
  const struggled = [];
  const skipped = [];
  for (const step of session.queue) {
    const result = session.results[step.page];
    if (result === 'done') done.push(step);
    else if (result === 'struggle') struggled.push(step);
    else skipped.push(step);
  }
  return {done, struggled, skipped, finished: session.index >= session.queue.length, total: session.queue.length};
}
