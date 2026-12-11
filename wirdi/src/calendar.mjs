/**
 * تصدير الورد إلى تقويم الجوال (ICS) — تنبيه نظامي بلا خادم ولا إشعارات مستحيلة.
 * الملف يُبنى نصًّا هنا، فلا اعتمادية ولا مكتبة.
 */

const pad = (value) => String(value).padStart(2, '0');

/** ينظّف النص من محارف ICS الخاصة (فاصلة، فاصلة منقوطة، شرطة مائلة، سطر جديد). */
export const escapeText = (text) => String(text)
  .replace(/\\/gu, '\\\\')
  .replace(/;/gu, '\\;')
  .replace(/,/gu, '\\,')
  .replace(/\r?\n/gu, '\\n');

const stamp = (date) => `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T`
  + `${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;

/**
 * حدث يومي متكرّر: «وِردي — ورد اليوم» في الساعة المطلوبة بالتوقيت المحلي
 * (وقت «عائم» بلا منطقة زمنية، فيعمل في كل بلد بلا حساب فروق التوقيت).
 */
export function calendarFile({startDay, hour = 20, count = 90, title = 'وِردي — ورد اليوم', note = 'افتح وِردي وأتمّ وردك: ٦٠٤ صفحة، واحدة كل يوم.', url} = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(String(startDay))) throw new Error('تاريخ بداية غير صالح');
  const [year, month, day] = startDay.split('-').map(Number);
  const safeHour = Math.min(23, Math.max(0, Math.trunc(hour)));
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Wirdi//Khatma//AR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:wirdi-daily-${startDay}@wirdi`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${year}${pad(month)}${pad(day)}T${pad(safeHour)}0000`,
    'DURATION:PT10M',
    `RRULE:FREQ=DAILY;COUNT=${Math.min(365, Math.max(1, Math.trunc(count)))}`,
    `SUMMARY:${escapeText(title)}`,
    `DESCRIPTION:${escapeText(url ? `${note} ${url}` : note)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.join('\r\n')}\r\n`;
}
