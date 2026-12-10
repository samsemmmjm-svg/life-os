/**
 * What arrives from outside the app: a shared text from the phone's share sheet,
 * or a long-press shortcut (`?quick=note|task|focus`). Landing on a link must
 * never lose the text, never trust it, and never open the same editor twice.
 */

export type IntakeKind = 'note' | 'task' | 'focus';
export type Intake = {kind: IntakeKind | null; title: string; body: string};

/** The same ceilings the editors and the API enforce, so a shared text can always be saved. */
export const intakeLimits = {title: 120, body: 12_000} as const;

const kinds: readonly IntakeKind[] = ['note', 'task', 'focus'];
const intakeParams = ['quick', 'title', 'text', 'url'] as const;

const clamp = (value: string, max: number) => value.length > max ? value.slice(0, max) : value;

/** First non-empty line — a shared sentence becomes a task title, not a paragraph. */
const firstLine = (value: string) => value.split(/\r?\n/).map((line) => line.trim()).find(Boolean) ?? '';

export function readIntake(search: string): Intake {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    return {kind: null, title: '', body: ''};
  }
  const requested = params.get('quick')?.trim().toLowerCase() ?? '';
  const kind = (kinds as readonly string[]).includes(requested) ? requested as IntakeKind : null;
  if (!kind) return {kind: null, title: '', body: ''};

  const title = clamp((params.get('title') ?? '').trim(), intakeLimits.title);
  const text = (params.get('text') ?? '').trim();
  const url = (params.get('url') ?? '').trim();

  if (kind === 'focus') return {kind, title: '', body: ''};
  if (kind === 'task') {
    const line = clamp(firstLine(title || text), intakeLimits.title);
    return {kind, title: line, body: ''};
  }
  // A note keeps everything: the sentence, what came with it, and the link if one was shared.
  const body = clamp([text, url].filter(Boolean).join('\n\n'), intakeLimits.body);
  return {kind, title, body};
}

/**
 * The same address without the intake parameters, so a reload or a bookmark does
 * not reopen the editor. Everything else — the page hash, other parameters — stays.
 */
export function stripIntake(href: string): string {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  for (const name of intakeParams) url.searchParams.delete(name);
  const query = url.searchParams.toString();
  return `${url.pathname}${query ? `?${query}` : ''}${url.hash}`;
}
