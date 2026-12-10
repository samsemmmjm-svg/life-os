// Outbox for writes made while the server is unreachable. Only creations and
// deletions of tasks and notes are queued; edits still need a live connection.
export type OutboxKind = 'task' | 'note';
export type OutboxOp = {id: string; kind: OutboxKind; op: 'create' | 'delete'; body?: Record<string, unknown>; targetId?: number; at: number};

export const outboxKey = 'masar.outbox.v1';
export const outboxLimit = 50;

type OutboxStorage = {getItem(key: string): string | null; setItem(key: string, value: string): void};

const store = (): OutboxStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

const kinds: OutboxKind[] = ['task', 'note'];
const validOp = (value: unknown): value is OutboxOp => {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<OutboxOp>;
  if (typeof item.id !== 'string' || !item.id) return false;
  if (!kinds.includes(item.kind as OutboxKind)) return false;
  if (item.op !== 'create' && item.op !== 'delete') return false;
  if (typeof item.at !== 'number' || !Number.isFinite(item.at)) return false;
  if (item.targetId !== undefined && (typeof item.targetId !== 'number' || !Number.isInteger(item.targetId))) return false;
  return true;
};

export function parseOutbox(raw: string | null): OutboxOp[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  const ops: OutboxOp[] = [];
  for (const item of parsed) {
    if (!validOp(item) || seen.has(item.id)) continue;
    seen.add(item.id);
    ops.push(item);
  }
  return ops.slice(-outboxLimit);
}

export const outboxCount = (ops: OutboxOp[]) => ops.length;

/** Oldest first, so creates land before their deletions, and capped so storage never balloons. */
export const enqueue = (ops: OutboxOp[], op: OutboxOp): OutboxOp[] =>
  [...ops.filter((item) => item.id !== op.id), op].sort((a, b) => a.at - b.at).slice(-outboxLimit);

export const dequeue = (ops: OutboxOp[], id: string): OutboxOp[] => ops.filter((op) => op.id !== id);

export const isOfflineError = (error: unknown) =>
  Boolean(error && typeof error === 'object' && (error as {status?: unknown}).status === 0);

export function readOutbox(storage: OutboxStorage | null = store()): OutboxOp[] {
  if (!storage) return [];
  try {
    return parseOutbox(storage.getItem(outboxKey));
  } catch {
    return [];
  }
}

export function writeOutbox(ops: OutboxOp[], storage: OutboxStorage | null = store()): OutboxOp[] {
  if (storage) {
    try {
      storage.setItem(outboxKey, JSON.stringify(ops));
    } catch {
      // Keep the in-memory copy: the next flush can still try.
    }
  }
  return ops;
}
