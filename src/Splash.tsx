import {useEffect, useState} from 'react';
import {useT} from './i18n/provider';
import {BrandMark} from './logo';
import {requestSplash, shouldStopSplash, splashFadeOut} from './splash';

/**
 * Purely decorative first-paint overlay: the app shell, the passcode gate and
 * the data requests keep working underneath it (`pointer-events: none`).
 * K1: it fades as soon as the day is ready (never before 650ms, never later
 * than 1.3s), so a warm open feels instant and a slow one is still covered.
 */
export function Splash({ready}: {ready: boolean}) {
  const {t} = useT();
  // Decided during the initial render so the very first paint is covered; the
  // module-level guard keeps it to once per app open.
  const [visible, setVisible] = useState(requestSplash);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const started = Date.now();
    let poll = 0;
    let fade = 0;
    const tick = () => {
      if (shouldStopSplash({elapsed: Date.now() - started, ready})) {
        setLeaving(true);
        fade = window.setTimeout(() => setVisible(false), splashFadeOut);
        return;
      }
      poll = window.setTimeout(tick, 90);
    };
    tick();
    return () => {
      window.clearTimeout(poll);
      window.clearTimeout(fade);
    };
  }, [ready, visible]);

  if (!visible) return null;
  return <div className={`splash${leaving ? ' is-leaving' : ''}`} aria-hidden="true">
    <span className="splash-glow"/>
    <span className="splash-mark"><BrandMark size={64}/></span>
    <p className="splash-name">{t('app.name')}</p>
  </div>;
}
