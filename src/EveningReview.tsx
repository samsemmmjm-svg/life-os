import {type Note, type NoteInput} from './api';
import {useT} from './i18n/provider';
import {shortDay} from './time';
import {form, FormError, Label, Modal, SubmitButton, useFormDraft, useSubmit} from './ui';

/** B5: three short questions saved as today's note. */
export function EveningReview({date, save, onClose}: {date: string; save: (input: NoteInput) => Promise<Note>; onClose: () => void}) {
  const {t, locale} = useT();
  const draft = useFormDraft('evening.review');
  const submit = useSubmit(() => {draft.clear(); onClose();});
  const seed = draft.restored;
  return <Modal title={t('evening.title')} onClose={() => {if (!submit.busy) onClose();}}>
    <form key={draft.version} className="form-stack" onInput={(event) => draft.capture(event.currentTarget)} onSubmit={(event) => {
      const fields = form(event);
      const well = String(fields.get('well')).trim();
      const blocked = String(fields.get('blocked')).trim();
      const tomorrow = String(fields.get('tomorrow')).trim();
      if (!well && !blocked && !tomorrow) return;
      const body = t('evening.summary', {well: well || '—', blocked: blocked || '—', tomorrow: tomorrow || '—'});
      void submit.run(() => save({title: t('evening.noteTitle', {date: shortDay(date, locale)}), body, tags: []}), t('evening.saved'));
    }}>
      <p className="muted" style={{margin: 0}}>{t('evening.intro')}</p>
      {draft.hasRestored && <p className="draft-hint muted">{t('draft.restored')} <button type="button" className="text-button" onClick={() => draft.clear()}>{t('draft.discard')}</button></p>}
      <Label id="evening-well" text={t('evening.wentWell')}><textarea id="evening-well" name="well" dir="auto" rows={2} maxLength={600} defaultValue={seed.well}/></Label>
      <Label id="evening-blocked" text={t('evening.blocked')}><textarea id="evening-blocked" name="blocked" dir="auto" rows={2} maxLength={600} defaultValue={seed.blocked}/></Label>
      <Label id="evening-tomorrow" text={t('evening.tomorrow')}><input id="evening-tomorrow" name="tomorrow" dir="auto" maxLength={200} defaultValue={seed.tomorrow}/></Label>
      <FormError error={submit.error}/>
      <div className="form-actions">
        <SubmitButton busy={submit.busy}>{t('evening.save')}</SubmitButton>
        <button type="button" className="button secondary" disabled={submit.busy} onClick={onClose}>{t('common.cancel')}</button>
      </div>
    </form>
  </Modal>;
}
