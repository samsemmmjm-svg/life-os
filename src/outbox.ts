// Outbox for writes made while the server is unreachable: creates, deletes and
// edits of tasks, notes and habits. Edits coalesce per row so a long offline
// session still sends one request per row.
export type OutboxKind = 'task' | 'note' | 'habit';
export type OutboxOp = {
  id: string;
  kind: OutboxKind;
  op: 'create' | 'delete' | 'update';
  body?: Record<string, unknown>;
  /** Server id of the row being edited/deleted; negative for a queued create. */
  targetId?: number;
  /** Habit completions need the day they were ticked. */
  day?: string;
  at: number;
};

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

const kinds: OutboxKind[] = ['task', 'note', 'habit'];
const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
const validOp = (value: unknown): value is OutboxOp => {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<OutboxOp>;
  if (typeof item.id !== 'string' || !item.id) return false;
  if (!kinds.includes(item.kind as OutboxKind)) return false;
  if (item.op !== 'create' && item.op !== 'delete' && item.op !== 'update') return false;
  if (typeof item.at !== 'number' || !Number.isFinite(item.at)) return false;
  if (item.targetId !== undefined && (typeof item.targetId !== 'number' || !Number.isInteger(item.targetId))) return false;
  if (item.op === 'update' && item.targetId === undefined) return false;
  if (item.body !== undefined && (!item.body || typeof item.body !== 'object' || Array.isArray(item.body))) return false;
  if (item.day !== undefined && (typeof item.day !== 'string' || !dayPattern.test(item.day))) return false;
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

/** One stable id per row (and habit day), so repeated edits replace instead of piling up. */
export const updateId = (kind: OutboxKind, targetId: number, day?: string) => `update-${kind}-${targetId}${day ? `-${day}` : ''}`;

export function enqueueUpdate(ops: OutboxOp[], op: OutboxOp): OutboxOp[] {
  if (op.op !== 'update' || op.targetId === undefined) return enqueue(ops, op);
  const targetId = op.targetId;
  const sameRow = (item: OutboxOp) => item.kind === op.kind && item.targetId === targetId;
  // A pending delete wins: the row is leaving anyway.
  if (ops.some((item) => item.op === 'delete' && sameRow(item))) return ops;
  const createIndex = ops.findIndex((item) => item.op === 'create' && sameRow(item));
  // A row that only exists as a queued create carries the edit in that create.
  if (targetId < 0) {
    if (createIndex < 0) return ops;
    const merged = {...ops[createIndex], body: {...ops[createIndex].body, ...op.body}};
    return [...ops.slice(0, createIndex), merged, ...ops.slice(createIndex + 1)];
  }
  return enqueue(ops, {...op, id: updateId(op.kind, targetId, op.day)});
}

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
