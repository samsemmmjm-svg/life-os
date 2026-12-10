// Pure, dependency-free helpers for the backup screens so they can be tested
// directly with `node --test` (no DOM and no bundler involved).
export type BackupKind = 'daily' | 'pre-restore';
export type BackupCounts = {tasks: number; notes: number; habits: number; sessions: number};
export type BackupSummary = {name: string; kind: BackupKind; date: string; size: number; createdAt: string; counts: BackupCounts | null};

const numbers = new Intl.NumberFormat('ar');
const decimals = new Intl.NumberFormat('ar', {maximumFractionDigits: 1});

export const formatSize = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return `0 ك.ب`;
  if (bytes >= 1_048_576) return `${decimals.format(bytes / 1_048_576)} م.ب`;
  return `${numbers.format(Math.max(1, Math.round(bytes / 1024)))} ك.ب`;
};

export const backupTitle = (backup: Pick<BackupSummary, 'kind' | 'date'>): string =>
  backup.kind === 'daily' ? `نسخة يوم ${backup.date}` : 'نسخة أمان قبل استعادة';

export const backupMoment = (value: string): string => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'تاريخ غير معروف' : date.toLocaleString('ar', {dateStyle: 'short', timeStyle: 'short'});
};

export const retentionText = (daily: number, safety: number): string =>
  `نسخة يومية واحدة تُنشأ تلقائيًا، ويُحتفظ بآخر ${numbers.format(daily)} نسخ. قبل كل استعادة تُحفظ نسخة أمان (آخر ${numbers.format(safety)})، والأقدم يُحذف تلقائيًا.`;

export const countsText = (counts: BackupCounts | null): string =>
  counts
    ? `${numbers.format(counts.tasks)} مهام · ${numbers.format(counts.sessions)} جلسات · ${numbers.format(counts.notes)} ملاحظات · ${numbers.format(counts.habits)} عادات`
    : 'تعذّرت قراءة محتوى هذه النسخة';

export const restoreSummary = (counts: BackupCounts | null): string =>
  counts
    ? `تمت الاستعادة: ${numbers.format(counts.tasks)} مهام · ${numbers.format(counts.sessions)} جلسات · ${numbers.format(counts.notes)} ملاحظات · ${numbers.format(counts.habits)} عادات.`
    : 'تمت استعادة النسخة الاحتياطية بنجاح.';
