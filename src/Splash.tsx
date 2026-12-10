import {useEffect, useState} from 'react';
import {useT} from './i18n/provider';
import {BrandMark} from './logo';
import {requestSplash, splashDuration} from './splash';

/**
 * Purely decorative first-paint overlay: the app shell, the passcode gate and
 * the data requests keep working underneath it (`pointer-events: none`), and it
 * is removed from the DOM as soon as the 1.8s animation ends.
 */
export function Splash() {
  const {t} = useT();
  // Decided during the initial render so the very first paint is covered; the
  // module-level guard keeps it to once per app open.
  const [visible, setVisible] = useState(requestSplash);

  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => setVisible(false), splashDuration);
    return () => window.clearTimeout(timer);
  }, [visible]);

  if (!visible) return null;
  return <div className="splash" aria-hidden="true">
    <span className="splash-glow"/>
    <span className="splash-mark"><BrandMark size={64}/></span>
    <p className="splash-name">{t('app.name')}</p>
  </div>;
}
