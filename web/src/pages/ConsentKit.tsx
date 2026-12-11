/** Small pieces shared by the consent and legal settings pages. */

export const LEGAL_NOTE = 'This is not legal advice. Review all text and defaults. These templates are based on German law (GDPR, UWG, TDDDG, BGB); ask a lawyer or your data protection officer to review them.';

export function LegalNotice() {
  return (
    <p className="card legal-note" data-tour="consent-notice">
      <strong>{LEGAL_NOTE}</strong>
    </p>
  );
}

/** Workflow steps (email / SMS): a service message (invoice, appointment, confirmation) is not advertising and ignores the send rule. */
export function ServiceMessageFlag({ step, set }: { step: object; set: (patch: Record<string, unknown>) => void }) {
  return (
    <label className="check" data-tour="wf-service-flag">
      <input type="checkbox" checked={(step as { purpose?: string }).purpose === 'transactional'} onChange={(e) => set({ purpose: e.target.checked ? 'transactional' : undefined })} /> Service message (not marketing) — sent without marketing consent and marked as transactional
    </label>
  );
}

export interface ImportConsent {
  consent: 'legacy' | 'confirmed' | 'doi';
  consent_note: string;
  source_label: string;
}
export const IMPORT_CONSENT_DEFAULT: ImportConsent = { consent: 'legacy', consent_note: '', source_label: '' };

/** CSV import: record what is known about the contacts' consent in the consent ledger. */
export function ImportConsentFields({ value, onChange }: { value: ImportConsent; onChange: (v: ImportConsent) => void }) {
  const set = (patch: Partial<ImportConsent>) => onChange({ ...value, ...patch });
  return (
    <fieldset className="card" style={{ margin: '10px 0' }} data-tour="import-consent">
      <legend className="small">Contact consent</legend>
      <label className="field">
        <span>What do you know about consent?</span>
        <select value={value.consent} onChange={(e) => set({ consent: e.target.value as ImportConsent['consent'] })}>
          <option value="legacy">Legacy list — no proof (status “unknown”; source is recorded only)</option>
          <option value="confirmed">Consent is documented elsewhere</option>
          <option value="doi">Confirm by double opt-in (each person receives a confirmation email)</option>
        </select>
      </label>
      <label className="field">
        <span>List source</span>
        <input value={value.source_label} onChange={(e) => set({ source_label: e.target.value })} placeholder="e.g. 2026 trade show list or export from the previous CRM" />
      </label>
      {value.consent !== 'doi' && (
        <label className="field">
          <span>{value.consent === 'confirmed' ? 'How was consent given? (required for the record)' : 'Note (optional)'}</span>
          <input value={value.consent_note} onChange={(e) => set({ consent_note: e.target.value })} placeholder={value.consent === 'confirmed' ? 'e.g. old website sign-up form, double opt-in in the previous system' : ''} />
        </label>
      )}
      {value.consent === 'confirmed' && <small className="muted">Choose this only if you can provide proof. The note is recorded for each contact. Without proof, choose “Legacy list”.</small>}
      {value.consent === 'doi' && <small className="muted">A confirmation email to someone you have not contacted before may still be considered unsolicited marketing. Use this only when you have a legal basis.</small>}
    </fieldset>
  );
}
