import {useCallback, useEffect, useState} from 'react';
import {ArchiveRestore, CheckCircle2, Database, LoaderCircle, RotateCw, TriangleAlert} from 'lucide-react';
import {createBackup, getBackupLimits, getBackups, restoreBackup, type Backup, type BackupLimits, type RestoreResult} from './api';
import {backupMoment, backupTitle, countsText, formatSize, retentionText, restoreSummary} from './backupView';
import {Empty, FormError, Modal, useSubmit} from './ui';

export function Backups({onClose, onRestored}: {onClose: () => void; onRestored: (message: string) => void}) {
  const [items, setItems] = useState<Backup[] | null>(null);
  const [limits, setLimits] = useState<BackupLimits | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirming, setConfirming] = useState<Backup | null>(null);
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
      if (active) setError(err instanceof Error ? err.message : 'تعذّر تحميل النسخ الاحتياطية.');
    });
    return () => { active = false; };
  }, [reload]);

  const close = () => {
    if (submit.busy) return;
    if (result) {
      onRestored(restoreSummary(result.backup?.counts ?? null));
      return;
    }
    onClose();
  };

  const backupNow = () => void submit.run(async () => {
    const created = await createBackup();
    await reload();
    setNotice(created.created
      ? 'أُنشئت نسخة اليوم بنجاح.'
      : 'نسخة اليوم موجودة بالفعل (نسخة واحدة كل يوم). لالتقاط حالة فورية استخدم «تصدير» من القائمة.');
  });

  const restore = (backup: Backup) => void submit.run(async () => {
    setResult(await restoreBackup(backup.name));
  });

  const title = result ? 'تمت الاستعادة' : confirming ? 'استعادة نسخة احتياطية' : 'النسخ الاحتياطية';

  return <Modal title={title} tone={confirming && !result ? 'danger' : undefined} onClose={close}>
    <div className="form-stack" aria-busy={submit.busy}>
      {result ? <>
        <div className="notice success" role="status" aria-live="polite">
          <CheckCircle2 size={19}/>
          <span>{restoreSummary(result.backup?.counts ?? null)}</span>
        </div>
        {result.backup && <p className="muted" style={{margin: 0}}>من «{backupTitle(result.backup)}» · {backupMoment(result.backup.createdAt)}.</p>}
        <p className="muted" style={{margin: 0}}>حُفظت نسخة أمان من حالتك قبل الاستعادة وتظهر الآن في القائمة، ويمكنك استعادتها للتراجع.</p>
        <FormError error={error}/>
        <div className="form-actions">
          <button type="button" className="button primary" onClick={close} autoFocus>تم، حدّث البيانات</button>
        </div>
      </> : confirming ? <>
        <div className="notice" role="alert">
          <TriangleAlert size={19}/>
          <span>ستُستبدل كل البيانات الحالية (المهام والملاحظات والعادات والجلسات والإعدادات) بمحتوى «{backupTitle(confirming)}» من {backupMoment(confirming.createdAt)}.</span>
        </div>
        <p className="muted" style={{margin: 0}}>{countsText(confirming.counts)}</p>
        <p className="muted" style={{margin: 0}}>تُحفظ نسخة أمان من وضعك الحالي قبل الاستعادة، ويمكن التراجع عنها من القائمة.</p>
        <FormError error={submit.error}/>
        <div className="form-actions">
          <button type="button" className="button danger" disabled={submit.busy} onClick={() => restore(confirming)}>
            {submit.busy ? <><LoaderCircle className="spin" size={17}/>جارٍ الاستعادة…</> : 'استعادة الآن'}
          </button>
          <button type="button" className="button secondary" disabled={submit.busy} onClick={() => {setConfirming(null); submit.reset();}}>إلغاء</button>
        </div>
      </> : <>
        <p className="muted" style={{margin: 0}}>{limits ? retentionText(limits.daily, limits.safety) : 'تُنشأ نسخة يومية تلقائيًا على الخادم في data/backups، مع نسخ أمان قبل كل استعادة.'}</p>
        {notice && <div className="notice success" role="status" aria-live="polite"><Database size={18}/><span>{notice}</span></div>}
        <FormError error={submit.error || error}/>
        <div className="form-actions">
          <button type="button" className="button primary" disabled={submit.busy} onClick={backupNow}>
            {submit.busy ? <><LoaderCircle className="spin" size={17}/>جارٍ الإنشاء…</> : <><ArchiveRestore size={17}/>نسخة الآن</>}
          </button>
        </div>
        {items === null ? <div className="panel loading" role="status"><LoaderCircle className="spin" size={20}/>جارٍ تحميل النسخ…</div>
          : items.length ? <ul className="items backup-list">{items.map((backup) => <li key={backup.name} className="panel backup-row" data-backup-name={backup.name} data-kind={backup.kind}>
            <div className="min-w-0 grow">
              <h3 dir="auto">{backupTitle(backup)}</h3>
              <p className="muted">{backupMoment(backup.createdAt)} · {formatSize(backup.size)} · {countsText(backup.counts)}</p>
            </div>
            <button type="button" className="button secondary" disabled={submit.busy} aria-label={`استعادة ${backupTitle(backup)}`} onClick={() => {setNotice(''); submit.reset(); setConfirming(backup);}}>استعادة</button>
          </li>)}</ul>
          : <Empty icon={Database} title="لا نسخ احتياطية بعد" text="أنشئ نسخة الآن، أو أعد تشغيل الخادم لإنشاء نسخة اليوم تلقائيًا." action={<button type="button" className="button secondary" disabled={submit.busy} onClick={backupNow}><RotateCw size={17}/>نسخة الآن</button>}/>}
      </>}
    </div>
  </Modal>;
}
