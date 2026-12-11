import { useState, type ReactNode } from 'react';
import { Badge, Check, Modal } from '../ui';
import { CATEGORIES, SCOPES } from '../../../server/services/werkstatt/manifest';

/** Permissions (scopes) of plugins: the table the server checks against, the consent list and the consent dialog. Loaded with the pages that need it. */

/** Labels and risk of permission keys (the same table the server checks against). */
export const scopeInfos = (keys: string[]): ScopeInfo[] => keys.map((k) => ({ key: k, label: SCOPES[k]?.label ?? k, hint: SCOPES[k]?.hint ?? '', risk: SCOPES[k]?.risk ?? 'medium', write: !!SCOPES[k]?.write }));
export const CATEGORY_LABELS: Record<string, string> = Object.fromEntries(CATEGORIES);

export const RISK: Record<string, { label: string; tone: 'green' | 'yellow' | 'red' }> = { low: { label: 'low', tone: 'green' }, medium: { label: 'medium', tone: 'yellow' }, high: { label: 'high', tone: 'red' } };

export interface ScopeInfo {
  key: string;
  label: string;
  hint: string;
  risk: 'low' | 'medium' | 'high';
  write: boolean;
}

/** The consent list: what the plugin may do, with the risk of each permission. */
export function ScopeList({ scopes }: { scopes: ScopeInfo[] }) {
  if (!scopes.length) return <p className="muted">This plugin does not request permissions and cannot read or change data.</p>;
  return (
    <ul className="wk-scopes" data-tour="wk-scopes">
      {scopes.map((s) => (
        <li key={s.key}>
          <span>
            <strong>{s.label}</strong>
            <br />
            <span className="muted small">{s.hint}</span>
          </span>
          <Badge tone={RISK[s.risk]?.tone ?? 'gray'}>{s.write ? 'can edit · ' : 'can read · '}Risk: {RISK[s.risk]?.label ?? s.risk}</Badge>
        </li>
      ))}
    </ul>
  );
}


/**
 * The consent screen for every install, import and update: what the plugin may do, with the risk of each permission.
 * The server only accepts the install when the consent equals exactly this list.
 */
export function ConsentModal({ title, intro, scopes, confirm, busy, onConfirm, onClose, children }: { title: string; intro?: ReactNode; scopes: ScopeInfo[]; confirm: string; busy?: boolean; onConfirm: () => void; onClose: () => void; children?: ReactNode }) {
  const [ok, setOk] = useState(false);
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" data-tour="wk-consent-ok" disabled={!ok || busy} onClick={onConfirm}>
            {confirm}
          </button>
        </>
      }
    >
      {intro && <p>{intro}</p>}
      <h4>This plugin can</h4>
      <ScopeList scopes={scopes} />
      <p className="muted small">
        Everything runs with your permissions and only in this sub-account. A plugin cannot send, delete, or pay for anything, and it never sees your login details.
      </p>
      {children}
      <Check checked={ok} onChange={setOk} label="I have read and agree to the requested permissions." />
    </Modal>
  );
}
