import {useState, type FormEvent} from 'react';
import {KeyRound} from 'lucide-react';
import {changePasscode, clearAuthToken} from './api';
import {useT} from './i18n/provider';
import {useNotices} from './notices';
import {FormError, Modal, useSubmit} from './ui';

/** M4: set or change the passcode from inside the app, no env editing. */
export function PasscodeDialog({onClose, onLocked}: {onClose: () => void; onLocked: () => void}) {
  const {t} = useT();
  const {notify} = useNotices();
  const submit = useSubmit();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');

  const send = (event: FormEvent) => {
    event.preventDefault();
    void submit.run(async () => {
      const code = next.trim();
      if (code.length < 8) throw new Error(t('passcode.tooShort'));
      if (code !== confirm.trim()) throw new Error(t('passcode.mismatch'));
      await changePasscode(current.trim(), code);
      // The change rotates the session secret: lock the app and ask for the new code.
      clearAuthToken();
      notify('success', t('passcode.changed'));
      onLocked();
      onClose();
    });
  };

  return <Modal title={t('passcode.title')} onClose={() => {if (!submit.busy) onClose();}}>
    <form onSubmit={send} className="form-stack">
      <div className="flex items-center gap-2">
        <KeyRound size={20}/>
        <p className="muted" style={{margin: 0}}>{t('passcode.text')}</p>
      </div>
      <label className="form-stack" style={{gap: 6}}>
        <span>{t('passcode.current')}</span>
        <input type="password" value={current} onChange={(event) => setCurrent(event.target.value)} autoComplete="current-password" disabled={submit.busy} autoFocus/>
      </label>
      <label className="form-stack" style={{gap: 6}}>
        <span>{t('passcode.new')}</span>
        <input type="password" value={next} onChange={(event) => setNext(event.target.value)} autoComplete="new-password" disabled={submit.busy} placeholder={t('passcode.newHint')}/>
      </label>
      <label className="form-stack" style={{gap: 6}}>
        <span>{t('passcode.confirm')}</span>
        <input type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="new-password" disabled={submit.busy}/>
      </label>
      <FormError error={submit.error}/>
      <div className="form-actions">
        <button type="submit" className="button" disabled={submit.busy}>{submit.busy ? t('common.saving') : t('passcode.save')}</button>
        <button type="button" className="button secondary" disabled={submit.busy} onClick={onClose}>{t('common.cancel')}</button>
      </div>
    </form>
  </Modal>;
}
