import assert from 'node:assert/strict';
import test from 'node:test';

// The helpers live in a pure .ts module consumed by the UI. Node can import it
// directly once type stripping is available (>=22.18); older runtimes skip
// these assertions instead of failing the suite.
const strip = Boolean(process.features.typescript);

const counts = {tasks: 3, notes: 2, habits: 1, sessions: 5};
const daily = {name: 'life-2026-12-10.sqlite', kind: 'daily', date: '2026-12-10', size: 65_536, createdAt: '2026-12-10T02:22:44.544Z', counts};
const safety = {name: 'pre-restore-2026-12-10T02-22-46-086Z.sqlite', kind: 'pre-restore', date: '2026-12-10', size: 900, createdAt: '2026-12-10T02:22:46.086Z', counts: null};

test('backup view labels and sizes', {skip: strip ? false : 'Node without TypeScript type stripping'}, async () => {
  const {backupTitle, formatSize, backupMoment} = await import('../src/backupView.ts');
  assert.equal(backupTitle(daily), 'نسخة يوم 2026-12-10');
  assert.equal(backupTitle(safety), 'نسخة أمان قبل استعادة');

  assert.match(formatSize(65_536), /ك\.ب$/u);
  assert.match(formatSize(2_097_152), /م\.ب$/u);
  assert.match(formatSize(500), /ك\.ب$/u);
  assert.match(formatSize(0), /^0/u);
  assert.match(formatSize(-5), /^0/u);
  assert.notEqual(formatSize(65_536), formatSize(2_097_152));

  assert.equal(backupMoment('not-a-date'), 'تاريخ غير معروف');
  assert.ok(backupMoment(daily.createdAt).length > 0);
});

test('backup view retention and restore summaries mention the real limits', {skip: strip ? false : 'Node without TypeScript type stripping'}, async () => {
  const {retentionText, countsText, restoreSummary} = await import('../src/backupView.ts');
  const retention = retentionText(7, 2);
  assert.match(retention, /٧|7/u);
  assert.match(retention, /٢|2/u);
  assert.ok(retention.includes('نسخة أمان'));

  assert.match(countsText(counts), /مهام/u);
  assert.match(countsText(null), /تعذّرت/u);
  assert.match(restoreSummary(counts), /^تمت الاستعادة/u);
  assert.match(restoreSummary(null), /بنجاح/u);
});
