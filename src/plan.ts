// The three goals kept with a weekly review. Stored on the device (like pins),
// and mirrored into the review note so they survive in the data too.
export const planKey = 'masar.plan.v1';
export const planGoalLimit = 120;
export const planGoals = 3;

type PlanStorage = {getItem(key: string): string | null; setItem(key: string, value: string): void};

export type WeekPlan = {week: string; goals: string[]};

const store = (): PlanStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export const cleanGoals = (goals: string[]): string[] =>
  goals.map((goal) => goal.trim().slice(0, planGoalLimit)).filter(Boolean).slice(0, planGoals);

/** Monday-based week start for a `YYYY-MM-DD` day. */
export function weekStart(date: string): string {
  const value = new Date(`${date}T12:00:00`);
  const offset = (value.getDay() + 6) % 7;
  value.setDate(value.getDate() - offset);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
}

export function parsePlan(raw: string | null): WeekPlan | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const value = parsed as Partial<WeekPlan>;
    if (typeof value.week !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value.week)) return null;
    if (!Array.isArray(value.goals)) return null;
    const goals = cleanGoals(value.goals.filter((goal): goal is string => typeof goal === 'string'));
    return goals.length ? {week: value.week, goals} : null;
  } catch {
    return null;
  }
}

export function readPlan(storage: PlanStorage | null = store()): WeekPlan | null {
  if (!storage) return null;
  try {
    return parsePlan(storage.getItem(planKey));
  } catch {
    return null;
  }
}

export function writePlan(plan: WeekPlan | null, storage: PlanStorage | null = store()): WeekPlan | null {
  if (storage) {
    try {
      if (plan && plan.goals.length) storage.setItem(planKey, JSON.stringify(plan));
      else storage.setItem(planKey, '');
    } catch {
      // Storage may be unavailable; the card still works for this open.
    }
  }
  return plan;
}

/** Goals only count while they belong to the week of `date`. */
export const planForWeek = (plan: WeekPlan | null, date: string) => plan && plan.week === weekStart(date) ? plan.goals : [];

/** Plain-text block appended to the weekly review note. */
export const planSection = (goals: string[]) => cleanGoals(goals).map((goal, index) => `${index + 1}. ${goal}`).join('\n');
