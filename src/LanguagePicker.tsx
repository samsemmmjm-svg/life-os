import {localeNames, locales} from './i18n';
import {useT} from './i18n/provider';

/**
 * Compact language switch shared by the data menu and the passcode gate.
 * Each button keeps its own `lang` so screen readers and fonts stay correct.
 */
export function LanguagePicker() {
  const {locale, setLocale, t} = useT();
  return <div className="segments language-picker" role="group" aria-label={t('app.language')}>
    {locales.map((code) => <button
      key={code}
      type="button"
      lang={code}
      aria-pressed={locale === code}
      onClick={() => setLocale(code)}
    >{localeNames[code]}</button>)}
  </div>;
}
