// The next date of a repeating task. Computed from the day it was due, so a
// weekly task keeps its weekday even when it is completed late, and a monthly
// task on the 31st lands on the last day of a shorter month instead of skipping it.

export const recurrences = Object.freeze(['none', 'daily', 'weekly', 'monthly']);

const dayPattern = /^(\d{4})-(\d{2})-(\d{2})$/u;
const pad = (value) => String(value).padStart(2, '0');

function parts(day) {
  const match = dayPattern.exec(typeof day === 'string' ? day : '');
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, date));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== date) return null;
  return {year, month, date};
}

export function nextDue(day, recurrence) {
  const base = parts(day);
  if (!base || recurrence === 'none' || !recurrences.includes(recurrence)) return null;
  if (recurrence === 'monthly') {
    const month = base.month === 12 ? 1 : base.month + 1;
    const year = base.month === 12 ? base.year + 1 : base.year;
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return `${year}-${pad(month)}-${pad(Math.min(base.date, lastDay))}`;
  }
  const moved = new Date(Date.UTC(base.year, base.month - 1, base.date + (recurrence === 'weekly' ? 7 : 1)));
  return `${moved.getUTCFullYear()}-${pad(moved.getUTCMonth() + 1)}-${pad(moved.getUTCDate())}`;
}
