import {useCallback, useEffect, useState} from 'react';
import {ArchiveRestore, Database, LoaderCircle, RotateCw, TriangleAlert} from 'lucide-react';
import {createBackup, getBackups, restoreBackup, type Backup} from './api';
import {numeral} from './time';
import {Empty, FormError, Modal, useSubmit} from './ui';

const formatSize = (bytes: number) => bytes >= 1_048_576
  ? `${(bytes / 1_048_576).toLocaleString('ar', {maximumFractionDigits: 1})} م.ب`
  : `${numeral(Math.max(1, Math.round(bytes / 1024)))} ك.ب`;
const moment = (value: string) => new Date(value).toLocaleString('ar', {dateStyle: 'short', timeStyle: 'short'});
const describe = (backup: Backup) => backup.kind === 'daily' ? `نسخة يوم ${backup.date}` : 'نسخة أمان قبل استعادة';

export function Backups({onClose, onRestored}: {onClose: () => void; onRestored: () => void}) {
  const [items, setItems] = useState<Backup[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirming, setConfirming] = useState<Backup | null>(null);
  const submit = useSubmit();

  const load = useCallback(async () => {
    try {
      setItems(await getBackups());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تحميل النسخ الاحتياطية.');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const backupNow = () => void submit.run(async () => {
    const result = await createBackup();
    await load();
    setNotice(result.created
      ? 'أُنشئت نسخة اليوم بنجاح.'
      : 'نسخة اليوم موجودة بالفعل (نسخة واحدة كل يوم). لالتقاط حالة فورية استخدم «تصدير» من الرأس.');
  });

  const restore = (backup: Backup) => void submit.run(async () => {
    await restoreBackup(backup.name);
    onRestored();
  });

  return <Modal title={confirming ? 'استعادة نسخة احتياطية' : 'النسخ الاحتياطية'} tone={confirming ? 'danger' : undefined} onClose={() => {if (!submit.busy) confirming ? setConfirming(null) : onClose();}}>
    {confirming ? <div className="form-stack">
      <div className="notice" role="alert"><TriangleAlert size={19}/><span>ستُستبدل كل البيانات الحالية (المهام والملاحظات والعادات والجلسات والإعدادات) بمحتوى «{describe(confirming)}» من {moment(confirming.createdAt)}.</span></div>
      {confirming.counts && <p className="muted" style={{margin: 0}}>تحتوي على {numeral(confirming.counts.tasks)} مهام و{numeral(confirming.counts.sessions)} جلسات و{numeral(confirming.counts.notes)} ملاحظات و{numeral(confirming.counts.habits)} عادات.</p>}
      <p className="muted" style={{margin: 0}}>تُحفظ نسخة أمان من وضعك الحالي قبل الاستعادة، ويمكن التراجع عنها من القائمة.</p>
      <FormError error={submit.error}/>
      <div className="form-actions">
        <button type="button" className="button danger" disabled={submit.busy} onClick={() => restore(confirming)}>{submit.busy ? <><LoaderCircle className="spin" size={17}/>جارٍ الاستعادة…</> : 'استعادة الآن'}</button>
        <button type="button" className="button secondary" disabled={submit.busy} onClick={() => setConfirming(null)}>إلغاء</button>
      </div>
    </div> : <>
      <div className="form-stack">
        <p className="muted" style={{margin: 0}}>يُنشئ الخادم نسخة تلقائية واحدة كل يوم (آخر {numeral(7)} نسخ). ملفات النسخ محفوظة في <code>data/backups/</code> على جهازك.</p>
        {notice && <div className="notice success" role="status"><Database size={18}/><span>{notice}</span></div>}
        <div className="form-actions">
          <button type="button" className="button primary" disabled={submit.busy} onClick={backupNow}>{submit.busy ? <><LoaderCircle className="spin" size={17}/>جارٍ الإنشاء…</> : <><ArchiveRestore size={17}/>نسخة الآن</>}</button>
        </div>
        <FormError error={submit.error || error}/>
        {items === null ? <div className="panel loading" role="status"><LoaderCircle className="spin" size={20}/>جارٍ تحميل النسخ…</div>
          : items.length ? <ul className="items backup-list">{items.map((backup) => <li key={backup.name} className="panel backup-row" data-backup-name={backup.name}>
            <div className="min-w-0 grow">
              <h3 dir="auto">{describe(backup)}</h3>
              <p className="muted">{moment(backup.createdAt)} · {formatSize(backup.size)}{backup.counts && ` · ${numeral(backup.counts.tasks)} مهام · ${numeral(backup.counts.sessions)} جلسات`}</p>
            </div>
            <button type="button" className="button secondary" disabled={submit.busy} onClick={() => setConfirming(backup)}>استعادة</button>
          </li>)}</ul>
          : <Empty icon={Database} title="لا نسخ احتياطية بعد" text="أنشئ نسخة الآن، أو أعد تشغيل الخادم لإنشاء نسخة اليوم تلقائيًا." action={<button type="button" className="button secondary" disabled={submit.busy} onClick={backupNow}><RotateCw size={17}/>نسخة الآن</button>}/>}
      </div>
    </>}
  </Modal>;
}
