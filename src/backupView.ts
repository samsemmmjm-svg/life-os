// Pure, dependency-free helpers for the backup screens so they can be tested
// directly with `node --test` (no DOM and no bundler involved).
import {translate, type Locale} from './i18n/index.ts';
import {formatMoment} from './time.ts';

export type BackupKind = 'daily' | 'pre-restore';
export type BackupCounts = {tasks: number; notes: number; habits: number; sessions: number};
export type BackupSummary = {name: string; kind: BackupKind; date: string; size: number; createdAt: string; counts: BackupCounts | null};

const formatters = new Map<Locale, {numbers: Intl.NumberFormat; decimals: Intl.NumberFormat}>();

function formats(locale: Locale) {
  const cached = formatters.get(locale);
  if (cached) return cached;
  const built = {
    numbers: new Intl.NumberFormat(locale),
    decimals: new Intl.NumberFormat(locale, {maximumFractionDigits: 1}),
  };
  formatters.set(locale, built);
  return built;
}

export const formatSize = (bytes: number, locale: Locale): string => {
  const {numbers, decimals} = formats(locale);
  const unit = {
    kb: translate(locale, 'backview.kb'),
    mb: translate(locale, 'backview.mb'),
  };
  if (!Number.isFinite(bytes) || bytes <= 0) return `0 ${unit.kb}`;
  if (bytes >= 1_048_576) return `${decimals.format(bytes / 1_048_576)} ${unit.mb}`;
  return `${numbers.format(Math.max(1, Math.round(bytes / 1024)))} ${unit.kb}`;
};

export const backupTitle = (backup: Pick<BackupSummary, 'kind' | 'date'>, locale: Locale): string =>
  backup.kind === 'daily'
    ? translate(locale, 'backview.daily', {date: backup.date})
    : translate(locale, 'backview.safety');

export const backupMoment = (value: string, locale: Locale): string => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? translate(locale, 'backview.unknownDate') : formatMoment(value, locale);
};

export const retentionText = (daily: number, safety: number, locale: Locale): string => {
  const {numbers} = formats(locale);
  return translate(locale, 'backview.retention', {daily: numbers.format(daily), safety: numbers.format(safety)});
};

const countsVars = (counts: BackupCounts, locale: Locale) => {
  const {numbers} = formats(locale);
  return {
    tasks: numbers.format(counts.tasks),
    notes: numbers.format(counts.notes),
    habits: numbers.format(counts.habits),
    sessions: numbers.format(counts.sessions),
  };
};

export const countsText = (counts: BackupCounts | null, locale: Locale): string =>
  counts ? translate(locale, 'backview.counts', countsVars(counts, locale)) : translate(locale, 'backview.countsUnknown');

export const restoreSummary = (counts: BackupCounts | null, locale: Locale): string =>
  counts ? translate(locale, 'backview.restored', countsVars(counts, locale)) : translate(locale, 'backview.restoredOk');
