import type {Locale} from './i18n/index.ts';

export const dayKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const dateOnly = (value: string) => new Date(`${value}T12:00:00`);
/** Milliseconds left until local midnight — the dashboard's "left today" counter. */
export function remainingToday(now = new Date()) {
  const end = new Date(now);
  end.setHours(24, 0, 0, 0);
  return Math.max(0, end.getTime() - now.getTime());
}
export function shiftDay(value: string, offset: number) {
  const date = dateOnly(value);
  date.setDate(date.getDate() + offset);
  return dayKey(date);
}

// One Intl instance per locale, built on demand: switching language must never
// show dates or numbers formatted for the previous one.
type Formats = {
  full: Intl.DateTimeFormat;
  short: Intl.DateTimeFormat;
  week: Intl.DateTimeFormat;
  month: Intl.DateTimeFormat;
  clock: Intl.DateTimeFormat;
  moment: Intl.DateTimeFormat;
  number: Intl.NumberFormat;
};

const cache = new Map<Locale, Formats>();

function formats(locale: Locale): Formats {
  const cached = cache.get(locale);
  if (cached) return cached;
  const built: Formats = {
    full: new Intl.DateTimeFormat(locale, {weekday: 'long', month: 'long', day: 'numeric'}),
    short: new Intl.DateTimeFormat(locale, {month: 'short', day: 'numeric'}),
    week: new Intl.DateTimeFormat(locale, {weekday: 'short'}),
    month: new Intl.DateTimeFormat(locale, {month: 'short'}),
    clock: new Intl.DateTimeFormat(locale, {hour: 'numeric', minute: '2-digit'}),
    moment: new Intl.DateTimeFormat(locale, {dateStyle: 'short', timeStyle: 'short'}),
    number: new Intl.NumberFormat(locale),
  };
  cache.set(locale, built);
  return built;
}

export const fullDay = (value: string, locale: Locale) => formats(locale).full.format(dateOnly(value));
export const shortDay = (value: string, locale: Locale) => formats(locale).short.format(dateOnly(value));
export const weekday = (value: string, locale: Locale) => formats(locale).week.format(dateOnly(value));
export const monthShort = (month: string, locale: Locale) => formats(locale).month.format(dateOnly(`${month}-01`));
export const formatClock = (value: string, locale: Locale) => formats(locale).clock.format(new Date(value));
export const formatMoment = (value: string, locale: Locale) => formats(locale).moment.format(new Date(value));
export const numeral = (value: number, locale: Locale) => formats(locale).number.format(value);

export const timerClock = (milliseconds: number) => {
  const seconds = Math.ceil(milliseconds / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};
