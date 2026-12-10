import {useCallback, useEffect, useState} from 'react';
import {ArchiveRestore, CheckCircle2, Database, LoaderCircle, RotateCw, TriangleAlert} from 'lucide-react';
import {createBackup, getBackupLimits, getBackups, restoreBackup, type Backup, type BackupLimits, type RestoreResult} from './api';
import {backupMoment, backupTitle, countsText, formatSize, retentionText, restoreSummary} from './backupView';
import {useT} from './i18n/provider';
import {confirmMatches, DangerConfirm, Empty, FormError, Modal, useSubmit} from './ui';

export function Backups({onClose, onRestored}: {onClose: () => void; onRestored: (message: string) => void}) {
  const {t, locale} = useT();
  const [items, setItems] = useState<Backup[] | null>(null);
  const [limits, setLimits] = useState<BackupLimits | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirming, setConfirming] = useState<Backup | null>(null);
  const [word, setWord] = useState('');
  const [result, setResult] = useState<RestoreResult | null>(null);
  const submit = useSubmit();

  const reload = useCallback(async () => {
    const [list, limit] = await Promise.all([getBackups(), getBackupLimits().catch(() => null)]);
    setItems(list);
    setLimits(limit);
    setError('');
  }, []);

  useEffect(() => {
    let active = true;
    void reload().catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : t('back.loadFailed'));
    });
    return () => { active = false; };
  }, [reload, t]);

  const close = () => {
    if (submit.busy) return;
    if (result) {
      onRestored(restoreSummary(result.backup?.counts ?? null, locale));
      return;
    }
    onClose();
  };

  const backupNow = () => void submit.run(async () => {
    const created = await createBackup();
    await reload();
    setNotice(created.created ? t('back.created') : t('back.exists'));
  });

  const restore = (backup: Backup) => void submit.run(async () => {
    setResult(await restoreBackup(backup.name));
  });

  const title = result ? t('back.restoredTitle') : confirming ? t('back.confirmTitle') : t('back.title');

  return <Modal title={title} tone={confirming && !result ? 'danger' : undefined} onClose={close}>
    <div className="form-stack" aria-busy={submit.busy}>
      {result ? <>
        <div className="notice success" role="status" aria-live="polite">
          <CheckCircle2 size={19}/>
          <span>{restoreSummary(result.backup?.counts ?? null, locale)}</span>
        </div>
        {result.backup && <p className="muted" style={{margin: 0}}>{t('back.from', {title: backupTitle(result.backup, locale), moment: backupMoment(result.backup.createdAt, locale)})}</p>}
        <p className="muted" style={{margin: 0}}>{t('back.safetySaved')}</p>
        <FormError error={error}/>
        <div className="form-actions">
          <button type="button" className="button primary" onClick={close} autoFocus>{t('back.done')}</button>
        </div>
      </> : confirming ? <>
        <div className="notice" role="alert">
          <TriangleAlert size={19}/>
          <span>{t('back.replace', {title: backupTitle(confirming, locale), moment: backupMoment(confirming.createdAt, locale)})}</span>
        </div>
        <p className="muted" style={{margin: 0}}>{countsText(confirming.counts, locale)}</p>
        <p className="muted" style={{margin: 0}}>{t('back.safetyNote')}</p>
        <DangerConfirm id="restore-confirm" word={t('confirm.word')} value={word} onChange={setWord}/>
        <FormError error={submit.error}/>
        <div className="form-actions">
          <button type="button" className="button danger" disabled={submit.busy || !confirmMatches(word, t('confirm.word'))} onClick={() => restore(confirming)}>
            {submit.busy ? <><LoaderCircle className="spin" size={17}/>{t('back.restoring')}</> : t('back.restoreNow')}
          </button>
          <button type="button" className="button secondary" disabled={submit.busy} onClick={() => {setConfirming(null); setWord(''); submit.reset();}}>{t('common.cancel')}</button>
        </div>
      </> : <>
        <p className="muted" style={{margin: 0}}>{limits ? retentionText(limits.daily, limits.safety, locale) : t('back.limitsFallback')}</p>
        {notice && <div className="notice success" role="status" aria-live="polite"><Database size={18}/><span>{notice}</span></div>}
        <FormError error={submit.error || error}/>
        <div className="form-actions">
          <button type="button" className="button primary" disabled={submit.busy} onClick={backupNow}>
            {submit.busy ? <><LoaderCircle className="spin" size={17}/>{t('back.creating')}</> : <><ArchiveRestore size={17}/>{t('back.createNow')}</>}
          </button>
        </div>
        {items === null ? <div className="panel loading" role="status"><LoaderCircle className="spin" size={20}/>{t('back.loading')}</div>
          : items.length ? <ul className="items backup-list">{items.map((backup) => <li key={backup.name} className="panel backup-row" data-backup-name={backup.name} data-kind={backup.kind}>
            <div className="min-w-0 grow">
              <h3 dir="auto">{backupTitle(backup, locale)}</h3>
              <p className="muted">{backupMoment(backup.createdAt, locale)} · {formatSize(backup.size, locale)} · {countsText(backup.counts, locale)}</p>
            </div>
            <button type="button" className="button secondary" disabled={submit.busy} aria-label={t('back.restoreAria', {title: backupTitle(backup, locale)})} onClick={() => {setNotice(''); setWord(''); submit.reset(); setConfirming(backup);}}>{t('back.restore')}</button>
          </li>)}</ul>
          : <Empty icon={Database} title={t('back.empty')} text={t('back.emptyText')} action={<button type="button" className="button secondary" disabled={submit.busy} onClick={backupNow}><RotateCw size={17}/>{t('back.createNow')}</button>}/>}
      </>}
    </div>
  </Modal>;
}
