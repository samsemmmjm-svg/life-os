import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {CheckCircle2, CircleAlert, X} from 'lucide-react';
import {addNotice, dropNotice, type Notice, type NoticeTone} from './feedback';
import {useT} from './i18n/provider';

type NoticesValue = {
  items: Notice[];
  notify: (tone: NoticeTone, text: string, action?: {label: string; run: () => void; duration?: number}) => string;
  dismiss: (id: string) => void;
};

const fallback: NoticesValue = {items: [], notify: () => '', dismiss: () => undefined};
const NoticesContext = createContext<NoticesValue>(fallback);

const lifetime = {success: 5_000, error: 9_000};

export function NoticeProvider({children}: {children: ReactNode}) {
  const [items, setItems] = useState<Notice[]>([]);
  const counter = useRef(0);
  const timers = useRef(new Map<string, number>());

  const dismiss = useCallback((id: string) => {
    setItems((list) => dropNotice(list, id));
    const timer = timers.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const notify = useCallback((tone: NoticeTone, text: string, action?: {label: string; run: () => void; duration?: number}) => {
    counter.current += 1;
    const notice: Notice = {id: `notice-${counter.current}`, tone, text, ...(action ? {action: {label: action.label, run: action.run}} : {})};
    setItems((list) => addNotice(list, notice));
    const span = action?.duration ?? lifetime[tone];
    timers.current.set(notice.id, window.setTimeout(() => dismiss(notice.id), span));
    return notice.id;
  }, [dismiss]);

  useEffect(() => {
    const pending = timers.current;
    return () => { for (const timer of pending.values()) window.clearTimeout(timer); };
  }, []);

  const value = useMemo(() => ({items, notify, dismiss}), [items, notify, dismiss]);
  return <NoticesContext.Provider value={value}>{children}</NoticesContext.Provider>;
}

export const useNotices = () => useContext(NoticesContext);

/** Single application-wide notice area: one success at a time, errors first. */
export function NoticeList() {
  const {items, dismiss} = useNotices();
  const {t} = useT();
  if (!items.length) return null;
  return <div className="notice-list" role="region" aria-label={t('notice.region')}>
    {items.map((notice) => <div
      key={notice.id}
      className={`notice ${notice.tone === 'success' ? 'success' : ''}`}
      role={notice.tone === 'error' ? 'alert' : 'status'}
      aria-live={notice.tone === 'error' ? 'assertive' : 'polite'}
    >
      {notice.tone === 'success' ? <CheckCircle2 size={19}/> : <CircleAlert size={19}/>}
      <span>{notice.text}</span>
      {notice.action && <button type="button" className="text-button notice-action" onClick={() => {notice.action?.run(); dismiss(notice.id);}}>{notice.action.label}</button>}
      <button type="button" className="icon-button" aria-label={t('common.hideNotice')} onClick={() => dismiss(notice.id)}><X size={17}/></button>
    </div>)}
  </div>;
}
