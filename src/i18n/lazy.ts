/**
 * Dictionaries for the two non-default languages arrive as their own chunks.
 * This keeps one request per locale, shares it between concurrent callers, and
 * allows a retry after a failure instead of caching the failure forever.
 */
export type DictionaryLoader = () => Promise<Record<string, string>>;

export type LocaleLoader = {
  /** The dictionary if it is already here, otherwise null. */
  get(locale: string): Record<string, string> | null;
  /** Loads once; resolves with null when the locale has no loader or the load failed. */
  load(locale: string): Promise<Record<string, string> | null>;
  /** Locales this loader knows how to fetch. */
  locales(): string[];
};

export function createLocaleLoader(loaders: Record<string, DictionaryLoader>): LocaleLoader {
  const loaded = new Map<string, Record<string, string>>();
  const inflight = new Map<string, Promise<Record<string, string> | null>>();
  const has = (locale: string) => Object.hasOwn(loaders, locale);

  return {
    get: (locale) => (has(locale) ? loaded.get(locale) ?? null : null),
    locales: () => Object.keys(loaders),
    load(locale) {
      if (!has(locale)) return Promise.resolve(null);
      const ready = loaded.get(locale);
      if (ready) return Promise.resolve(ready);
      const running = inflight.get(locale);
      if (running) return running;
      const task = loaders[locale]()
        .then((dictionary) => {
          loaded.set(locale, dictionary);
          return dictionary;
        })
        .catch(() => null)
        .finally(() => inflight.delete(locale));
      inflight.set(locale, task);
      return task;
    },
  };
}
