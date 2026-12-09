export const dayKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const dateOnly = (value: string) => new Date(`${value}T12:00:00`);
export function shiftDay(value: string, offset: number) {
  const date = dateOnly(value);
  date.setDate(date.getDate() + offset);
  return dayKey(date);
}
const full = new Intl.DateTimeFormat('ar', {weekday: 'long', month: 'long', day: 'numeric'});
const short = new Intl.DateTimeFormat('ar', {month: 'short', day: 'numeric'});
const week = new Intl.DateTimeFormat('ar', {weekday: 'short'});
const clock = new Intl.DateTimeFormat('ar', {hour: 'numeric', minute: '2-digit'});
const number = new Intl.NumberFormat('ar');
export const fullDay = (value: string) => full.format(dateOnly(value));
export const shortDay = (value: string) => short.format(dateOnly(value));
export const weekday = (value: string) => week.format(dateOnly(value));
export const formatClock = (value: string) => clock.format(new Date(value));
export const numeral = (value: number) => number.format(value);
export const timerClock = (milliseconds: number) => {
  const seconds = Math.ceil(milliseconds / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};