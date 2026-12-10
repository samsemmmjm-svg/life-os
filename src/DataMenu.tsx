import {Database, FileDown, FileUp} from 'lucide-react';
import {Modal} from './ui';

export function DataMenu({busy, onClose, onBackups, onExport, onImport}: {
  busy: boolean;
  onClose: () => void;
  onBackups: () => void;
  onExport: () => void;
  onImport: () => void;
}) {
  return <Modal title="البيانات والنسخ" onClose={() => {if (!busy) onClose();}}>
    <div className="form-stack">
      <p className="muted" style={{margin: 0}}>أدِر النسخ الاحتياطية أو صدّر بياناتك كملف JSON واستعدها لاحقًا.</p>
      <div className="menu-actions">
        <button type="button" className="menu-button" data-action="backups" disabled={busy} onClick={onBackups}>
          <Database size={19}/>
          <span><strong>النسخ الاحتياطية</strong><small>نسخة يومية على الخادم، استعادة، ونسخ أمان</small></span>
        </button>
        <button type="button" className="menu-button" data-action="export" disabled={busy} onClick={onExport}>
          <FileDown size={19}/>
          <span><strong>تصدير نسخة JSON</strong><small>احفظ نسخة كاملة خارج الهاتف</small></span>
        </button>
        <button type="button" className="menu-button" data-action="import" disabled={busy} onClick={onImport}>
          <FileUp size={19}/>
          <span><strong>استيراد نسخة JSON</strong><small>يستبدل البيانات الحالية بالكامل</small></span>
        </button>
      </div>
      <div className="form-actions"><button type="button" className="button secondary" disabled={busy} onClick={onClose}>إغلاق</button></div>
    </div>
  </Modal>;
}
