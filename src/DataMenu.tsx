import {useState} from 'react';
import {Database, FileDown, FileUp, KeyRound, RefreshCw} from 'lucide-react';
import {LanguagePicker} from './LanguagePicker';
import {useT} from './i18n/provider';
import {useNotices} from './notices';
import {formatMoment, numeral} from './time';
import {readWeekStart, writeWeekStart, type WeekStart} from './weekStart';
import {readPlan, rekeyPlan, writePlan} from './plan';
import {Modal} from './ui';

export function DataMenu({busy, date, lastSync, pending, onClose, onBackups, onExport, onImport, onSync, onWeekStartChange, onPasscode}: {
  busy: boolean;
  date: string;
  lastSync: number | null;
  pending: number;
  onClose: () => void;
  onBackups: () => void;
  onExport: () => void;
  onImport: () => void;
  onSync: () => void;
  onWeekStartChange: () => void;
  onPasscode: () => void;
}) {
  const {t, locale} = useT();
  const {notify} = useNotices();
  const [weekStart, setWeekStart] = useState<WeekStart>(readWeekStart);
  const chooseWeekStart = (value: WeekStart) => {
    setWeekStart(writeWeekStart(value));
    // J1: keep this week's goals, re-keyed to the new week start.
    const saved = readPlan();
    const migrated = rekeyPlan(saved, date, value);
    if (migrated && migrated.week !== saved?.week) writePlan(migrated);
    notify('success', t('menu.weekStartSaved'));
    onWeekStartChange();
  };
  return <Modal title={t('menu.title')} onClose={() => {if (!busy) onClose();}}>
    <div className="form-stack">
      <div className="field"><span>{t('app.language')}</span><LanguagePicker/></div>
      <div className="field">
        <span>{t('menu.weekStart')}</span>
        <div className="chip-row" role="group" aria-label={t('menu.weekStart')}>
          {(['sun', 'mon'] as const).map((value) => <button key={value} type="button" className="chip" aria-pressed={weekStart === value} onClick={() => chooseWeekStart(value)}>
            {t(value === 'sun' ? 'menu.weekStartSun' : 'menu.weekStartMon')}
          </button>)}
        </div>
      </div>
      <div className="sync-block">
        <div>
          <strong>{t('menu.sync')}</strong>
          <p className="muted">{lastSync === null ? t('menu.neverSynced') : t('menu.lastSync', {time: formatMoment(new Date(lastSync).toISOString(), locale)})}{pending > 0 ? ` · ${t('menu.pending', {count: numeral(pending, locale)})}` : ''}</p>
        </div>
        <button type="button" className="button secondary" disabled={busy} onClick={onSync}><RefreshCw size={17}/>{t('menu.syncNow')}</button>
      </div>
      <p className="muted" style={{margin: 0}}>{t('menu.text')}</p>
      <div className="menu-actions">
        <button type="button" className="menu-button" data-action="backups" disabled={busy} onClick={onBackups}>
          <Database size={19}/>
          <span><strong>{t('menu.backups')}</strong><small>{t('menu.backupsHint')}</small></span>
        </button>
        <button type="button" className="menu-button" data-action="export" disabled={busy} onClick={onExport}>
          <FileDown size={19}/>
          <span><strong>{t('menu.export')}</strong><small>{t('menu.exportHint')}</small></span>
        </button>
        <button type="button" className="menu-button" data-action="import" disabled={busy} onClick={onImport}>
          <FileUp size={19}/>
          <span><strong>{t('menu.import')}</strong><small>{t('menu.importHint')}</small></span>
        </button>
        <button type="button" className="menu-button" data-action="passcode" onClick={onPasscode}>
          <KeyRound size={19}/>
          <span><strong>{t('menu.passcode')}</strong><small>{t('menu.passcodeHint')}</small></span>
        </button>
      </div>
      <p className="muted menu-version" style={{margin: 0, textAlign: 'center'}}>{t('menu.version', {version: __APP_VERSION__})}</p>
      <div className="form-actions"><button type="button" className="button secondary" disabled={busy} onClick={onClose}>{t('common.close')}</button></div>
    </div>
  </Modal>;
}
