import assert from 'node:assert/strict';
import test from 'node:test';
import {calendarFile, escapeText} from '../src/calendar.mjs';

test('the reminder is a valid daily calendar event', () => {
  const file = calendarFile({startDay: '2026-12-11', hour: 20, count: 90});
  assert.ok(file.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(file.trimEnd().endsWith('END:VCALENDAR'));
  assert.match(file, /DTSTART:20261211T200000/);
  assert.match(file, /RRULE:FREQ=DAILY;COUNT=90/);
  assert.match(file, /BEGIN:VALARM/);
  assert.equal(file.includes('\n') && !file.includes('\r\n'), false, 'uses CRLF line endings');
});

test('the hour is clamped and the count is bounded', () => {
  assert.match(calendarFile({startDay: '2026-12-11', hour: 44}), /T230000/);
  assert.match(calendarFile({startDay: '2026-12-11', hour: -5}), /T000000/);
  assert.match(calendarFile({startDay: '2026-12-11', count: 5000}), /COUNT=365/);
  assert.match(calendarFile({startDay: '2026-12-11', count: 0}), /COUNT=1/);
});

test('text with ICS characters is escaped, not broken', () => {
  assert.equal(escapeText('a,b;c\\d\ne'), 'a\\,b\\;c\\\\d\\ne');
  const file = calendarFile({startDay: '2026-12-11', title: 'وِردي، اليوم'});
  assert.match(file, /SUMMARY:وِردي، اليوم/, 'the Arabic comma is a normal character, not an ICS separator');
  const ascii = calendarFile({startDay: '2026-12-11', title: 'a,b;c'});
  assert.match(ascii, /SUMMARY:a\\,b\\;c/);
});

test('a malformed start date is refused instead of emitting a broken file', () => {
  assert.throws(() => calendarFile({startDay: '11-12-2026'}), /تاريخ/);
  assert.throws(() => calendarFile({}), /تاريخ/);
});
