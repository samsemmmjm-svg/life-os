// Locale core: dictionaries, direction, formatting entry points and the module
// level "current locale" used by code that runs outside React (api, time, …).
// It has no DOM or React dependency beyond guarded `document`/`localStorage`
// access, so `node --test` can import it directly.
import {ar, localeKeys, type Key} from './ar.ts';
import {en} from './en.ts';
import {fr} from './fr.ts';

export type {Key};
export {localeKeys};
export type Locale = 'ar' | 'en' | 'fr';
export type Dictionary = Record<Key, string>;

export const locales: readonly Locale[] = ['ar', 'en', 'fr'];
export const dictionaries: Record<Locale, Dictionary> = {ar, en, fr};
export const localeNames: Record<Locale, string> = {ar: 'العربية', en: 'English', fr: 'Français'};
export const localeStorageKey = 'masar.lang.v1';

export const isLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && (locales as readonly string[]).includes(value);

export const dirOf = (locale: Locale): 'rtl' | 'ltr' => locale === 'ar' ? 'rtl' : 'ltr';

/** Replaces `{name}` tokens; unknown tokens are left untouched. */
export function fill(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (token: string, name: string) =>
    Object.hasOwn(vars, name) ? String(vars[name]) : token);
}

export function translate(locale: Locale, key: Key, vars?: Record<string, string | number>): string {
  const template = dictionaries[locale]?.[key] ?? ar[key];
  return fill(template, vars);
}

export function storedLocale(): Locale {
  try {
    const saved = globalThis.localStorage?.getItem(localeStorageKey);
    return isLocale(saved) ? saved : 'ar';
  } catch {
    return 'ar';
  }
}

let current: Locale = storedLocale();

export const getLocale = (): Locale => current;

/** Applies a locale to the module state, the document and storage. */
export function setLocale(locale: Locale): void {
  current = locale;
  try {
    globalThis.localStorage?.setItem(localeStorageKey, locale);
  } catch {
    // Private browsing can block storage; the choice then lasts for the session.
  }
  applyDocumentLocale(locale);
}

export function applyDocumentLocale(locale: Locale): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.lang = locale;
  root.dir = dirOf(locale);
}

/** Translates with the current locale — for non-React helpers. */
export const t = (key: Key, vars?: Record<string, string | number>): string => translate(current, key, vars);
