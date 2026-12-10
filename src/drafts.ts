// Autosaved form drafts: writing is cheap, reading tolerates any leftover junk,
// and nothing here touches the server.
export type DraftFields = Record<string, string>;
export const draftPrefix = 'masar.draft.v1.';

type DraftStorage = {getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void};

const store = (): DraftStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export const draftKey = (form: string) => `${draftPrefix}${form}`;
export const isEmptyDraft = (fields: DraftFields) => Object.values(fields).every((value) => !value.trim());

export function readDraft(form: string, storage: DraftStorage | null = store()): DraftFields | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(draftKey(form));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const fields: DraftFields = {};
    for (const [name, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'string') fields[name] = value;
    }
    return Object.keys(fields).length && !isEmptyDraft(fields) ? fields : null;
  } catch {
    return null;
  }
}

export function writeDraft(form: string, fields: DraftFields, storage: DraftStorage | null = store()): DraftFields {
  if (storage) {
    try {
      storage.setItem(draftKey(form), JSON.stringify(fields));
    } catch {
      // Private mode or a full quota: the open form still works, just unguarded.
    }
  }
  return fields;
}

export function clearDraft(form: string, storage: DraftStorage | null = store()): void {
  if (!storage) return;
  try {
    storage.removeItem(draftKey(form));
  } catch {
    // Nothing to do when storage is unavailable.
  }
}
