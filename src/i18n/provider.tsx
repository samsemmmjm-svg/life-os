import {createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode} from 'react';
import {
  applyDocumentLocale,
  dirOf,
  getLocale,
  setLocale as applyLocale,
  translate,
  type Key,
  type Locale,
} from './index';

export type I18n = {
  locale: Locale;
  dir: 'rtl' | 'ltr';
  t: (key: Key, vars?: Record<string, string | number>) => string;
  setLocale: (locale: Locale) => void;
};

const fallback: I18n = {
  locale: 'ar',
  dir: 'rtl',
  t: (key, vars) => translate('ar', key, vars),
  setLocale: () => undefined,
};

const I18nContext = createContext<I18n>(fallback);

export function I18nProvider({children}: {children: ReactNode}) {
  const [locale, setLocaleState] = useState<Locale>(getLocale);

  // Runs before the first paint so `<html lang/dir>` never mismatches the UI.
  useLayoutEffect(() => applyDocumentLocale(locale), [locale]);

  useEffect(() => {
    document.title = translate(locale, 'app.title');
    document.querySelector('meta[name="description"]')?.setAttribute('content', translate(locale, 'app.description'));
  }, [locale]);

  const change = useCallback((next: Locale) => {
    applyLocale(next);
    setLocaleState(next);
  }, []);

  const value = useMemo<I18n>(() => ({
    locale,
    dir: dirOf(locale),
    t: (key, vars) => translate(locale, key, vars),
    setLocale: change,
  }), [locale, change]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Every component that renders text uses this, so a switch re-renders it. */
export const useT = (): I18n => useContext(I18nContext);
