// Nudge the user to download an off-device copy now and then. Pure and injectable.

export const lastExportKey = 'masar.export.v1';
export const snoozeKey = 'masar.export.snooze.v1';
/** Two weeks without a downloaded copy is enough to ask again. */
export const reminderDays = 14;
const dayMs = 86_400_000;

type ExportStorage = {getItem(key: string): string | null; setItem(key: string, value: string): void};

const store = (): ExportStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export function readLastExport(storage: ExportStorage | null = store()): number | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(lastExportKey);
    if (!raw) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export function writeLastExport(at = Date.now(), storage: ExportStorage | null = store()): number | null {
  if (!storage) return null;
  try {
    storage.setItem(lastExportKey, String(at));
    return at;
  } catch {
    return null;
  }
}

export const daysSince = (at: number, now = Date.now()) => Math.max(0, Math.floor((now - at) / dayMs));

/** «Later» hides the reminder for a week instead of nagging on every visit. */
export const snoozeDays = 7;

export function readSnooze(storage: ExportStorage | null = store()): number | null {
  if (!storage) return null;
  try {
    const value = Number(storage.getItem(snoozeKey));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export function snoozeReminder(now = Date.now(), storage: ExportStorage | null = store()): number {
  const until = now + snoozeDays * dayMs;
  if (storage) {
    try {
      storage.setItem(snoozeKey, String(until));
    } catch {
      // A failed snooze only means the reminder shows again.
    }
  }
  return until;
}

/** The reminder needs real data and an old (or missing) download. */
export function reminderDue(input: {lastExport: number | null; now?: number; hasData: boolean; days?: number; snoozedUntil?: number | null}): boolean {
  if (!input.hasData) return false;
  const now = input.now ?? Date.now();
  if (input.snoozedUntil && input.snoozedUntil > now) return false;
  if (input.lastExport === null) return true;
  return daysSince(input.lastExport, now) >= (input.days ?? reminderDays);
}
