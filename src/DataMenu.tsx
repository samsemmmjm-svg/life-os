import {Database, FileDown, FileUp} from 'lucide-react';
import {LanguagePicker} from './LanguagePicker';
import {useT} from './i18n/provider';
import {Modal} from './ui';

export function DataMenu({busy, onClose, onBackups, onExport, onImport}: {
  busy: boolean;
  onClose: () => void;
  onBackups: () => void;
  onExport: () => void;
  onImport: () => void;
}) {
  const {t} = useT();
  return <Modal title={t('menu.title')} onClose={() => {if (!busy) onClose();}}>
    <div className="form-stack">
      <div className="field"><span>{t('app.language')}</span><LanguagePicker/></div>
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
      </div>
      <div className="form-actions"><button type="button" className="button secondary" disabled={busy} onClick={onClose}>{t('common.close')}</button></div>
    </div>
  </Modal>;
}
