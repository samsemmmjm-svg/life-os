import assert from 'node:assert/strict';
import test from 'node:test';

// The helpers live in pure .ts modules consumed by the UI. Node can import them
// directly once type stripping is available (>=22.18); older runtimes skip
// these assertions instead of failing the suite.
const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';

// English and French live in their own chunks now; load them before asserting
// their wording (the app does the same through ensureLocale).
const loadLocales = async () => {
  const {ensureLocale} = await import('../src/i18n/index.ts');
  for (const locale of ['en', 'fr']) await ensureLocale(locale);
};

const counts = {tasks: 3, notes: 2, habits: 1, sessions: 5};
const daily = {name: 'life-2026-12-10.sqlite', kind: 'daily', date: '2026-12-10', size: 65_536, createdAt: '2026-12-10T02:22:44.544Z', counts};
const safety = {name: 'pre-restore-2026-12-10T02-22-46-086Z.sqlite', kind: 'pre-restore', date: '2026-12-10', size: 900, createdAt: '2026-12-10T02:22:46.086Z', counts: null};

test('backup view labels and sizes', {skip}, async () => {
  const {backupTitle, formatSize, backupMoment} = await import('../src/backupView.ts');
  await loadLocales();
  assert.equal(backupTitle(daily, 'ar'), 'نسخة يوم 2026-12-10');
  assert.equal(backupTitle(safety, 'ar'), 'نسخة أمان قبل استعادة');
  assert.equal(backupTitle(daily, 'en'), 'Daily backup 2026-12-10');
  assert.equal(backupTitle(safety, 'fr'), 'Copie de sécurité avant restauration');

  assert.match(formatSize(65_536, 'ar'), /ك\.ب$/u);
  assert.match(formatSize(2_097_152, 'ar'), /م\.ب$/u);
  assert.match(formatSize(500, 'ar'), /ك\.ب$/u);
  assert.match(formatSize(0, 'ar'), /^0/u);
  assert.match(formatSize(-5, 'ar'), /^0/u);
  assert.notEqual(formatSize(65_536, 'ar'), formatSize(2_097_152, 'ar'));

  assert.match(formatSize(65_536, 'en'), /KB$/u);
  assert.match(formatSize(2_097_152, 'en'), /MB$/u);
  assert.match(formatSize(65_536, 'fr'), /Ko$/u);

  assert.equal(backupMoment('not-a-date', 'ar'), 'تاريخ غير معروف');
  assert.equal(backupMoment('not-a-date', 'en'), 'Unknown date');
  assert.ok(backupMoment(daily.createdAt, 'ar').length > 0);
  assert.notEqual(backupMoment(daily.createdAt, 'ar'), backupMoment(daily.createdAt, 'fr'));
});

test('backup view retention and restore summaries mention the real limits', {skip}, async () => {
  const {retentionText, countsText, restoreSummary} = await import('../src/backupView.ts');
  await loadLocales();
  const retention = retentionText(7, 2, 'ar');
  assert.match(retention, /٧|7/u);
  assert.match(retention, /٢|2/u);
  assert.ok(retention.includes('نسخة أمان'));

  const retentionEn = retentionText(7, 2, 'en');
  assert.match(retentionEn, /7/);
  assert.match(retentionEn, /2/);
  assert.match(retentionEn, /safety copy/u);

  assert.match(countsText(counts, 'ar'), /مهام/u);
  assert.match(countsText(null, 'ar'), /تعذّرت/u);
  assert.match(countsText(counts, 'en'), /3 tasks/u);
  assert.match(countsText(null, 'fr'), /Impossible de lire/u);

  assert.match(restoreSummary(counts, 'ar'), /^تمت الاستعادة/u);
  assert.match(restoreSummary(null, 'ar'), /بنجاح/u);
  assert.match(restoreSummary(counts, 'en'), /^Restored: 3 tasks/u);
  assert.match(restoreSummary(null, 'fr'), /succès/u);
});
