import { useState } from 'react';
import { api, d } from '../api';
import { Icon } from '../icons';
import { Badge, Field, Input, Modal, Select, act, useLoad } from '../ui';
import { CLOUD_LEGAL_LABELS, type CloudMe } from './CloudKit';

/** Cloud-Konto → Daten & Konto: export, support access, contracts (AVV) and deleting the account. */

const SUPPORT: [string, string][] = [
  ['0', 'Off — support cannot access my account'],
  ['1', "1 hour"],
  ['24', "24 hours"],
  ['168', "7 days"],
  ['720', "30 days"],
];

function DeleteModal({ me, onClose, onDone }: { me: CloudMe; onClose: () => void; onDone: () => void }) {
  const [confirm, setConfirm] = useState('');
  const [password, setPassword] = useState('');
  const t = me.tenant;
  return (
    <Modal
      title="Delete account"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn danger"
            disabled={confirm !== t.name}
            onClick={async () => {
              if (await act(() => api.post('/api/cloud/delete', { confirm, password }), 'Deletion requested')) {
                onDone();
                onClose();
              }
            }}
          >
            Delete account
          </button>
        </>
      }
    >
      <p>
        Your subscription ends immediately and the account becomes read-only. After a grace period, <strong>all data is permanently deleted</strong> — contacts, messages, files, users{t.entitlements.client_accounts ? ' and all customer accounts' : ''}. Until then, you can undo the deletion and export everything.
      </p>
      <Field label={`Type “${t.name}” to confirm`}>
        <Input value={confirm} onChange={setConfirm} autoFocus />
      </Field>
      <Field label="Password" hint="Leave this field blank if you sign in with Google only.">
        <Input type="password" value={password} onChange={setPassword} autoComplete="current-password" />
      </Field>
    </Modal>
  );
}

export function CloudData({ me, reload }: { me: CloudMe; reload: () => void }) {
  const t = me.tenant;
  const legal = useLoad(() => api.get<{ current: { doc: string; version: number }[]; accepted: { doc: string; version: number; at: string }[] }>('/api/cloud/legal'), []);
  const [del, setDel] = useState(false);
  const [support, setSupport] = useState('24');
  const last = (doc: string) => legal.data?.accepted.find((a) => a.doc === doc);
  return (
    <>
      <div className="card" data-tour="cloud-export">
        <h3 style={{ marginTop: 0 }}>Export data</h3>
        <p className="muted">
          Download all your data as a ZIP: one JSON and one CSV file per table (contacts, tasks, messages, invoices, and more), plus your uploaded files. Passwords and keys are excluded. Available at any time, even if the account is read-only.
        </p>
        <a className="btn" href="/api/cloud/export" download>
          <Icon name="download" /> Download export
        </a>
      </div>

      <div className="card" data-tour="cloud-support">
        <h3 style={{ marginTop: 0 }}>
          Support access {t.support.active ? <Badge tone="yellow">enabled until {d(t.support.until)}</Badge> : <Badge>off</Badge>}
        </h3>
        <p className="muted">
          By default, no one at the provider can access your account. If you need help, grant temporary access. Every access is recorded in your log (Settings → Log).
        </p>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div className="grow">
            <Field label="Approval">
              <Select value={support} onChange={setSupport} options={SUPPORT} />
            </Field>
          </div>
          <button className="btn" style={{ marginBottom: 12 }} onClick={async () => (await act(() => api.put('/api/cloud/support', { hours: Number(support) }), Number(support) ? "Approved" : "Revoke")) && reload()}>
            Save
          </button>
          {t.support.active && (
            <button className="btn secondary" style={{ marginBottom: 12 }} onClick={async () => (await act(() => api.put('/api/cloud/support', { hours: 0 }), "Revoke")) && reload()}>
              Revoke access now
            </button>
          )}
        </div>
      </div>

      <div className="card" data-tour="cloud-contracts">
        <h3 style={{ marginTop: 0 }}>Contracts</h3>
        <p className="muted">The data processing agreement (DPA) with your company, in the version you accepted.</p>
        <div className="actions">
          <a className="btn secondary" href="/api/cloud/avv" download>
            <Icon name="doc" /> DPA as PDF
          </a>
          <a className="btn secondary" href="/api/cloud/avv?format=html" download>
            DPA as HTML
          </a>
          <a className="btn ghost" href="/cloud/legal/agb" target="_blank" rel="noopener noreferrer">
            Read terms of service
          </a>
          <a className="btn ghost" href="/cloud/legal/datenschutz" target="_blank" rel="noopener noreferrer">
            Read privacy policy
          </a>
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>
          Accepted: {(Object.keys(CLOUD_LEGAL_LABELS) as (keyof typeof CLOUD_LEGAL_LABELS)[]).map((k) => (last(k) ? `${CLOUD_LEGAL_LABELS[k]} v${last(k)!.version} (${d(last(k)!.at)})` : null)).filter(Boolean).join(' · ') || '–'}
        </p>
      </div>

      <div className="card cloud-danger" data-tour="cloud-delete">
        <h3 style={{ marginTop: 0 }}>Delete account</h3>
        {t.deletion?.reason === 'self' ? (
          <>
            <p>Deletion is scheduled for {d(t.deletion.at)}. You can undo it until then.</p>
            <button className="btn secondary" onClick={async () => (await act(() => api.post('/api/cloud/delete/undo', {}), 'Deletion canceled')) && reload()}>
              Undo deletion
            </button>
          </>
        ) : (
          <>
            <p className="muted">Ends your subscription and permanently deletes all data after a grace period. Export anything you want to keep first.</p>
            <button className="btn danger" onClick={() => setDel(true)}>
              Delete account…
            </button>
          </>
        )}
      </div>
      {del && <DeleteModal me={me} onClose={() => setDel(false)} onDone={reload} />}
    </>
  );
}
