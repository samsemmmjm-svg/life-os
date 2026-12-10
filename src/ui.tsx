import {EmptyArt, type EmptyArtKind} from './EmptyArt';
import {useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode} from 'react';
import {Check, LoaderCircle, X, type LucideIcon} from 'lucide-react';
import {errorText} from './feedback';
import {useT} from './i18n/provider';
import {useNotices} from './notices';
import {prefersReducedMotion} from './motion';
import {clearDraft, isEmptyDraft, readDraft, writeDraft, type DraftFields} from './drafts';

export function Empty({icon: Icon, title, text, action, art}: {icon: LucideIcon; title: string; text: string; action?: ReactNode; art?: EmptyArtKind}) {
  return <div className={`empty panel${art ? ' has-art' : ''}`}>{art ? <EmptyArt kind={art}/> : <span className="empty-icon"><Icon size={24} strokeWidth={1.7}/></span>}<h3>{title}</h3><p>{text}</p>{action}</div>;
}

export function SectionTitle({title, action}: {title: string; action?: ReactNode}) {
  return <div className="section-title flex items-center justify-between gap-3"><h2>{title}</h2>{action}</div>;
}

export function Modal({title, onClose, children, tone}: {title: string; onClose: () => void; children: ReactNode; tone?: 'danger'}) {
  const {t} = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const startedOnBackdrop = useRef(false);
  const id = useId();
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    el.showModal();
    // showModal focuses the close button first; keep the intended field focused instead.
    const autofocus = el.querySelector<HTMLElement>('[autofocus]');
    (autofocus ?? el).focus();
    return () => {
      el.close();
      previous?.focus();
    };
  }, []);
  return <dialog
    ref={dialog}
    className={`modal ${tone === 'danger' ? 'danger-modal' : ''}`}
    aria-labelledby={id}
    tabIndex={-1}
    onCancel={(event) => {event.preventDefault(); onClose();}}
    onPointerDown={(event) => {startedOnBackdrop.current = event.target === event.currentTarget;}}
    onClick={(event) => {
      if (startedOnBackdrop.current && event.target === event.currentTarget) onClose();
      startedOnBackdrop.current = false;
    }}
    onFocus={(event) => {
      const target = event.target;
      if (target instanceof HTMLElement && target !== event.currentTarget && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
        // Soft keyboards shrink the viewport; keep the focused field visible.
        target.scrollIntoView({block: 'nearest'});
      }
    }}
  >
    <div className="modal-inner">
      <header className="modal-header flex items-center justify-between gap-4"><h2 id={id}>{title}</h2><button type="button" className="icon-button" onClick={onClose} aria-label={t('common.close')}><X size={19}/></button></header>
      {children}
    </div>
  </dialog>;
}

export function useSubmit(onDone?: () => void) {
  const {notify} = useNotices();
  const {locale} = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);
  const run = async (action: () => Promise<unknown>, success?: string) => {
    if (running.current) return;
    running.current = true;
    setBusy(true); setError('');
    try {
      await action();
      // Success feedback only exists after the server confirmed the change.
      if (success) notify('success', success);
      onDone?.();
    } catch (raised) {
      setError(errorText(raised, 'error.save', locale));
    } finally {
      running.current = false; setBusy(false);
    }
  };
  const reset = useCallback(() => setError(''), []);
  return {busy, error, run, reset};
}

export function SubmitButton({busy, children, danger, disabled}: {busy: boolean; children: ReactNode; danger?: boolean; disabled?: boolean}) {
  return <button type="submit" className={`button ${danger ? 'danger' : 'primary'}`} disabled={busy || disabled}>{busy && <LoaderCircle size={17} className="spin" aria-hidden="true"/>}{children}</button>;
}

/**
 * N2: numbers travel to their new value instead of jumping. Never blocks the
 * final value, and settles instantly when the OS asks for less motion.
 */
export function CountUp({value, format, duration = 420}: {value: number; format: (n: number) => string; duration?: number}) {
  const [shown, setShown] = useState(() => prefersReducedMotion() ? value : 0);
  const from = useRef(prefersReducedMotion() ? value : 0);
  useEffect(() => {
    if (prefersReducedMotion() || from.current === value) {
      from.current = value;
      setShown(value);
      return;
    }
    const begin = from.current;
    const start = typeof performance === 'object' ? performance.now() : Date.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setShown(Math.round(begin + (value - begin) * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  // Screen readers get the final number once instead of every frame.
  return <><span aria-hidden="true">{format(shown)}</span><span className="visually-hidden">{format(value)}</span></>;
}

export function FormError({error}: {error: string}) { return error ? <p className="form-error" role="alert">{error}</p> : null; }

export function ConfirmDelete({name, onClose, onDelete, success}: {name: string; onClose: () => void; onDelete: () => Promise<unknown>; success?: string}) {
  const {t} = useT();
  const submit = useSubmit(onClose);
  return <Modal title={t('ui.deleteTitle')} tone="danger" onClose={() => {if (!submit.busy) onClose();}}>
    <form onSubmit={(event) => {event.preventDefault(); void submit.run(onDelete, success);}} className="form-stack">
      <p className="muted break-words">{t('ui.deleteBody', {name})}</p>
      <FormError error={submit.error}/>
      <div className="form-actions"><SubmitButton busy={submit.busy} danger>{t('common.delete')}</SubmitButton><button type="button" className="button secondary" disabled={submit.busy} onClick={onClose}>{t('common.cancel')}</button></div>
    </form>
  </Modal>;
}

export function Label({id, text, hint, children}: {id: string; text: string; hint?: string; children: ReactNode}) {
  return <div className="field"><label htmlFor={id}>{text}</label>{children}{hint && <small className="muted">{hint}</small>}</div>;
}

export function CheckButton({done, busy, disabled, onClick, label}: {done: boolean; busy?: boolean; disabled?: boolean; onClick: () => void; label: string}) {
  return <button type="button" aria-pressed={done} aria-label={label} disabled={busy || disabled} className={`check-button ${done ? 'checked' : ''}`} onClick={onClick}>
    {busy ? <LoaderCircle size={17} className="spin"/> : done ? <Check size={17} strokeWidth={2.6}/> : <span/>}
  </button>;
}

export const form = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  return new FormData(event.currentTarget);
};

/** Warns before a reload or tab close while unsaved text would be lost. */
export function useBeforeUnload(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const handler = (event: BeforeUnloadEvent) => {event.preventDefault(); event.returnValue = '';};
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [active]);
}

/** Fields captured from a form element as plain strings. */
export function formFields(element: HTMLFormElement): DraftFields {
  const fields: DraftFields = {};
  new FormData(element).forEach((value, name) => {
    if (typeof value === 'string') fields[name] = value;
  });
  return fields;
}

/**
 * Autosaves a form under a draft key and restores it on the next open. Only new
 * rows use it, so a stale draft can never overwrite something saved earlier.
 */
export function useFormDraft(key: string, enabled = true) {
  const [seed, setSeed] = useState<DraftFields | null>(() => (enabled ? readDraft(key) : null));
  const [dirty, setDirty] = useState(Boolean(seed));
  // Bumping the version remounts the form, so the defaults drop back to empty.
  const [version, setVersion] = useState(0);
  useBeforeUnload(dirty);

  const capture = (element: HTMLFormElement) => {
    const fields = formFields(element);
    if (isEmptyDraft(fields)) {
      clearDraft(key);
      setDirty(false);
      return;
    }
    writeDraft(key, fields);
    setDirty(true);
  };
  const clear = () => {
    clearDraft(key);
    setSeed(null);
    setDirty(false);
    setVersion((value) => value + 1);
  };
  return {restored: seed ?? {}, hasRestored: Boolean(seed), version, capture, clear};
}

/**
 * Typed confirmation for destructive actions: the danger button stays disabled
 * until the translated keyword is typed exactly.
 */
export function DangerConfirm({word, value, onChange, id}: {word: string; value: string; onChange: (value: string) => void; id: string}) {
  const {t} = useT();
  return <div className="field">
    <label htmlFor={id}>{t('ui.typeToConfirm', {word})}</label>
    <input id={id} dir="auto" value={value} onChange={(event) => onChange(event.target.value)} autoComplete="off" spellCheck={false}/>
    <small className="muted">{t('ui.typeToConfirmHint')}</small>
  </div>;
}

export const confirmMatches = (typed: string, word: string) => typed.trim().toLocaleLowerCase() === word.trim().toLocaleLowerCase();
