import { useEffect, useState } from 'react';
import { api, dt } from '../api';
import { Badge, Check, Field, Input, Link, Modal, Spinner, act, useLoad } from '../ui';

/**
 * Attribution → Tracking & Ad Accounts: Google Ads offline conversions – the Google counterpart of the Meta Conversions API card.
 * Which CRM events go to which conversion action, enhanced conversions for leads (hashed e-mail/phone), a dry run with
 * validate_only, and the upload log. Only contacts with marketing consent are uploaded. Server: modules/ads-conversions.ts.
 */

type Json = Record<string, any>;

const STATUS: Record<string, [string, 'gray' | 'green' | 'red' | 'blue' | 'yellow']> = {
  pending: ['Pending', 'blue'],
  retry: ['Retry scheduled', 'yellow'],
  sent: ['Uploaded', 'green'],
  duplicate: ['Already sent', 'green'],
  failed: ["Error", 'red'],
  blocked: ['No consent', 'gray'],
  skipped: ['Skipped', 'gray'],
};
const HINT: Record<string, string> = {
  deal_won: 'Value and currency come from the deal.',
  form_submitted: 'Optional fixed value per form; enter comma-separated IDs to include specific forms.',
  booking: 'Optional fixed value per appointment.',
  invoice_paid: 'Value and currency come from the invoice.',
};

export function GoogleConversions() {
  const st = useLoad(() => api.get<Json>('/api/ads/conversions'), []);
  const log = useLoad(() => api.get<Json[]>('/api/ads/conversions/log?limit=50'), []);
  const [f, setF] = useState<Json | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState('');
  const [check, setCheck] = useState<Json | null>(null);
  useEffect(() => {
    if (!st.data) return;
    setF(structuredClone(st.data.config));
    setEnabled(!!st.data.enabled);
  }, [st.data]);
  if (!st.data || !f) return <Spinner />;
  const s = st.data;
  const setEvent = (k: string, patch: Json) => setF({ ...f, events: { ...f.events, [k]: { ...f.events[k], ...patch } } });
  const run = async (key: string, fn: () => Promise<any>, ok?: string) => {
    setBusy(key);
    const r = await act(fn, ok);
    setBusy('');
    return r;
  };
  const counts: Json = s.counts ?? {};
  return (
    <div className="card gconv" data-tour="ads-gconv">
      <div className="gconv-head">
        <h2 style={{ margin: 0 }}>Google Ads: Offline-Conversions</h2>
        {!s.google.connected ? <Badge>Google Ads is not connected</Badge> : s.enabled ? <Badge tone={s.last_error ? 'red' : 'green'}>{s.last_error ? "Error" : 'Active'}</Badge> : <Badge>Off</Badge>}
      </div>
      <p className="muted small">
        Won deals, form submissions, appointments, and paid invoices are sent back to Google as conversions, using the contact's click ID (gclid, gbraid, wbraid). Enhanced lead conversions can also be sent (email and phone are sent only as SHA-256 hashes). <strong>Only contacts who consented to marketing</strong> (Consents → Tracking & Cookies) are uploaded.
      </p>
      {!s.google.connected && (
        <p className="small">
          Connect Google Ads first: <Link to="ads/connections">Ads → Connections</Link> (or enter credentials under “Google Ads” above).
        </p>
      )}
      {s.last_error && <p className="small" style={{ color: 'var(--red)' }}>{s.last_error}</p>}
      <Check checked={enabled} onChange={setEnabled} label="Conversions automatisch hochladen" />
      <div className="gconv-events">
        {(s.events as Json[]).map((e) => {
          const ev = f.events[e.key];
          return (
            <div key={e.key} className="gconv-event">
              <Check checked={!!ev.enabled} onChange={(v) => setEvent(e.key, { enabled: v })} label={e.label} />
              <div className="grid2">
                <Field label="Conversion action" hint={`customers/${s.google.customer_id || '1234567890'}/conversionActions/… or just the ID`}>
                  <Input value={ev.action} onChange={(v) => setEvent(e.key, { action: v })} placeholder="e.g. 987654321" />
                </Field>
                {(e.key === 'form_submitted' || e.key === 'booking') && (
                  <Field label="Wert (optional)" hint={HINT[e.key]}>
                    <Input value={ev.value || ''} onChange={(v) => setEvent(e.key, { value: v })} inputMode="decimal" placeholder="0" />
                  </Field>
                )}
                {e.key === 'form_submitted' && (
                  <Field label="Only these forms (optional)">
                    <Input value={(ev.form_ids ?? []).join(', ')} onChange={(v) => setEvent(e.key, { form_ids: v })} placeholder="All forms" />
                  </Field>
                )}
              </div>
              {(e.key === 'deal_won' || e.key === 'invoice_paid') && <p className="muted small">{HINT[e.key]}</p>}
            </div>
          );
        })}
      </div>
      <Check checked={!!f.enhanced_leads} onChange={(v) => setF({ ...f, enhanced_leads: v })} label="Enhanced conversions for leads: send hashed email/phone (including leads without a click ID)" />
      <div className="grid2">
        <Field label="Default currency">
          <Input value={f.currency} onChange={(v) => setF({ ...f, currency: v })} maxLength={3} />
        </Field>
      </div>
      <div className="actions gconv-actions">
        <button className="btn" disabled={!!busy} onClick={async () => (await run('save', () => api.put('/api/ads/conversions', { enabled, config: f }), "Saved")) && (st.reload(), log.reload())}>
          Save
        </button>
        <button className="btn secondary" disabled={!!busy || !s.google.connected} onClick={async () => {
          const r = await run('check', () => api.post<Json>('/api/ads/conversions/validate'));
          if (r) setCheck(r);
        }}>
          Validate only (test run)
        </button>
        {s.enabled && (
          <button className="btn secondary" disabled={!!busy} onClick={async () => (await run('run', () => api.post('/api/ads/conversions/run'), 'Warteschlange abgearbeitet')) && (st.reload(), log.reload())}>
          Upload now
          </button>
        )}
      </div>
      <p className="muted small">
        {counts.sent ?? 0} uploaded · {(counts.pending ?? 0) + (counts.retry ?? 0)} pending · {counts.failed ?? 0} failed · {counts.blocked ?? 0} without consent{s.last_run_at ? ` · last run ${dt(s.last_run_at)}` : ''}
      </p>
      {(log.data ?? []).length > 0 && (
        <details className="gconv-log">
          <summary>Protokoll ({log.data!.length})</summary>
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Event</th>
                  <th>Contact</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {log.data!.map((l) => (
                  <tr key={l.id}>
                    <td className="muted">{dt(l.created_at)}</td>
                    <td>
                      {(s.events as Json[]).find((e) => e.key === l.event)?.label ?? l.event}
                      {l.value ? <span className="muted small"> · {Number(l.value).toLocaleString('en-US')} {l.currency}</span> : null}
                      {l.click_kind ? <span className="muted small"> · {l.click_kind}</span> : null}
                    </td>
                    <td>{l.contact_name || '–'}</td>
                    <td>
                      <Badge tone={STATUS[l.status]?.[1] ?? 'gray'}>{STATUS[l.status]?.[0] ?? l.status}</Badge> <span className="muted small">{l.error}</span>
                    </td>
                    <td>
                      {['failed', 'retry', 'blocked', 'skipped'].includes(l.status) && (
                        <button className="btn secondary" disabled={!!busy} onClick={async () => (await run(`r${l.id}`, () => api.post(`/api/ads/conversions/${l.id}/retry`), 'Retry scheduled')) && log.reload()}>
                          Retry
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      {check && (
        <Modal title="Google validation test" onClose={() => setCheck(null)}>
          <p>{check.ok ? 'Google accepted everything. The validation test does not save anything.' : 'Google reported issues. The validation test does not save anything:'}</p>
          {check.sample && <p className="muted small">There are no pending conversions. A sample with a test email was checked.</p>}
          <ul className="gconv-check">
            {(check.results as Json[]).map((r, i) => (
              <li key={i}>
                <Badge tone={r.ok ? 'green' : 'red'}>{r.ok ? 'ok' : r.code || "Error"}</Badge> {r.order_id} {r.message && <span className="muted small">– {r.message}</span>}
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  );
}
