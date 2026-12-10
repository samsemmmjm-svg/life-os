// Request-scoped locale for the API. `AsyncLocalStorage` keeps validation
// helpers (store, api) free of a locale parameter without extra dependencies.
import {AsyncLocalStorage} from 'node:async_hooks';
import {messages, serverLocales} from './messages.mjs';

const storage = new AsyncLocalStorage();

export function translate(locale, key, params = {}) {
  const template = messages[locale]?.[key] ?? messages.ar[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (token, name) => (Object.hasOwn(params, name) ? String(params[name]) : token));
}

/** First supported language in `Accept-Language`, Arabic otherwise. */
export function localeFrom(header) {
  if (typeof header !== 'string') return 'ar';
  const ranked = header
    .split(',')
    .map((part) => {
      const [tag = '', ...rest] = part.trim().split(';');
      const q = rest.map((item) => item.trim()).find((item) => item.startsWith('q='));
      return {tag: tag.toLowerCase(), weight: q ? Number(q.slice(2)) || 0 : 1};
    })
    .filter(({tag, weight}) => tag && weight > 0)
    .sort((a, b) => b.weight - a.weight);
  for (const {tag} of ranked) {
    const base = tag.split('-')[0];
    if (serverLocales.includes(base)) return base;
  }
  return 'ar';
}

export const currentLocale = () => storage.getStore() ?? 'ar';

/** Translates with the locale of the running request. */
export const t = (key, params) => translate(currentLocale(), key, params);

export function withLocale(req, res, next) {
  // The response body depends on Accept-Language, so tell caches about it.
  res.set('Vary', 'Accept-Language');
  storage.run(localeFrom(req.headers['accept-language']), next);
}
