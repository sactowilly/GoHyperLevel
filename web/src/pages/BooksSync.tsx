import { useEffect, useState } from 'react';
import { api, dt, money } from '../api';
import { Icon } from '../icons';
import { Badge, Check, Empty, Field, Input, Modal, Select, Spinner, act, confirmAsk, useLoad } from '../ui';

/**
 * Apps → Accounting: live sync with Lexware Office or sevDesk. Connect with the API key (sealed on the server, never shown
 * again), choose the mapping, test the connection; finalised invoices and credit notes go over by themselves, payments come
 * back every two hours. Queue with retry and the error log below. Server: modules/books-sync.ts, docs/integrations.md.
 */

type Json = Record<string, any>;
type Provider = 'lexware' | 'sevdesk';

const STATUS: Record<string, [string, 'gray' | 'green' | 'red' | 'blue' | 'yellow']> = {
  pending: ['Pending', 'blue'],
  running: ['In progress', 'blue'],
  retry: ['Retry scheduled', 'yellow'],
  done: ['Transferred', 'green'],
  failed: ["Error", 'red'],
  skipped: ['Skipped', 'gray'],
};
const BLURB: Record<Provider, string> = {
  lexware: 'Each finalized invoice is recorded in Lexware Office with your invoice number, customer, one line item per tax rate, and your PDF. Lexware does not create a second invoice.',
  sevdesk: 'Each finalized invoice is created in sevDesk with your invoice number, customer, and all line items, then marked as sent (without sending it). Credit notes are created as sevDesk credit notes.',
};

export function BooksSync() {
  const st = useLoad(() => api.get<Json>('/api/books-sync'), []);
  const jobs = useLoad(() => api.get<Json[]>('/api/books-sync/jobs?limit=50'), []);
  const log = useLoad(() => api.get<Json[]>('/api/books-sync/log?limit=50'), []);
  const [edit, setEdit] = useState<Provider | null>(null);
  const [backfill, setBackfill] = useState(false);
  const [busy, setBusy] = useState('');
  const reload = () => (st.reload(), jobs.reload(), log.reload());
  const run = async (key: string, fn: () => Promise<any>, ok?: string) => {
    setBusy(key);
    const r = await act(fn, ok);
    setBusy('');
    reload();
    return r;
  };
  if (st.error) return <Empty>{st.error}</Empty>;
  if (!st.data) return <Spinner />;
  const s = st.data;
  const active: Provider | '' = s.connected ? s.provider : '';
  const counts: Json = s.counts ?? {};
  return (
    <div className="books" data-tour="books-sync">
      <p className="muted">
        Invoices stay in HyperLevel and sync automatically to your accounting system. Finalized invoices and credit notes are sent immediately; payments sync back and are recorded here. The API key is stored encrypted and never shown again.
      </p>
      <div className="books-providers">
        {(s.providers as Json[]).map((p) => {
          const on = active === p.key;
          const other = !!active && !on;
          return (
            <div className="card books-provider" key={p.key} data-tour={`books-${p.key}`}>
              <div className="books-head">
                <span className="integ-ico">
                  <Icon name="invoices" size={18} />
                </span>
                <strong>{p.name}</strong>
                {on ? <Badge tone={!s.enabled ? 'gray' : s.last_test_ok === false || counts.failed ? 'red' : 'green'}>{!s.enabled ? 'Paused' : s.last_test_ok === false ? 'Test failed' : counts.failed ? `${counts.failed} errors` : 'Connected'}</Badge> : <Badge>Not connected</Badge>}
              </div>
              <p className="small">{BLURB[p.key as Provider]}</p>
              {on && s.last_test_at && (
                <p className="muted small">
                  Last test {dt(s.last_test_at)}: {s.last_test_result}
                </p>
              )}
              {on && s.last_pull_at && <p className="muted small">Payments last synced {dt(s.last_pull_at)}</p>}
              <div className="books-actions">
                <button className={on ? 'btn secondary' : 'btn'} disabled={other} title={other ? 'Another provider is already connected' : undefined} onClick={() => setEdit(p.key)}>
                  {on ? "Settings" : "Connect"}
                </button>
                {on && (
                  <>
                    <button className="btn secondary" disabled={!!busy} onClick={() => run('test', () => api.post('/api/books-sync/test'), 'Connection successful')}>
                      Test connection
                    </button>
                    <button className="btn secondary" disabled={!!busy || !s.options.pull_payments} onClick={() => run('pull', () => api.post('/api/books-sync/pull'), 'Payments synced')}>
                      <Icon name="refresh" /> Sync payments
                    </button>
                    <button className="btn secondary" disabled={!!busy} onClick={() => setBackfill(true)}>
                      Sync older invoices
                    </button>
                    <button className="btn ghost" disabled={!!busy} onClick={() => confirmAsk(`Disconnect ${p.name}? Existing records will remain there; new records will no longer sync.`) && run('del', () => api.del('/api/books-sync'), "Disconnected")}>
                      Disconnect
                    </button>
                  </>
                )}
              </div>
              <p className="muted small">
                {p.key_help}{' '}
                <a href={p.docs} target="_blank" rel="noreferrer noopener">
                  API documentation ↗
                </a>
              </p>
            </div>
          );
        })}
      </div>

      {active && (
        <div className="card" data-tour="books-queue">
          <div className="books-head">
            <h2 style={{ margin: 0 }}>Sync queue</h2>
            <span className="muted small">
              {counts.done ?? 0} transferred · {(counts.pending ?? 0) + (counts.running ?? 0) + (counts.retry ?? 0)} in progress · {counts.failed ?? 0} errors
            </span>
          </div>
          {!jobs.data ? (
            <Spinner />
          ) : !jobs.data.length ? (
            <p className="muted">Nothing synced yet. The next finalized invoice will sync automatically.</p>
          ) : (
            <div className="table-wrap">
              <table className="t">
                <thead>
                  <tr>
                    <th>Record</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Note</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {jobs.data.map((j) => (
                    <tr key={j.id}>
                      <td>
                        {j.kind === 'credit_note' ? "Credit note" : "Invoice"} {j.number}
                        <div className="muted small">{dt(j.created_at)}</div>
                      </td>
                      <td>{money(j.total_cents, j.currency)}</td>
                      <td>
                        <Badge tone={STATUS[j.status]?.[1] ?? 'gray'}>{STATUS[j.status]?.[0] ?? j.status}</Badge>
                        {j.status === 'retry' && <div className="muted small">Next attempt {dt(j.next_at)}</div>}
                      </td>
                      <td className="small">{j.last_error || (j.remote_id ? `ID ${j.remote_id}` : '')}</td>
                      <td>
                        {['failed', 'retry', 'skipped'].includes(j.status) && (
                          <button className="btn secondary" disabled={!!busy} onClick={() => run(`retry-${j.id}`, () => api.post(`/api/books-sync/jobs/${j.id}/retry`), 'Retry started')}>
                            Try again
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {active && (
        <div className="card" data-tour="books-log">
          <h2>Log</h2>
          {!log.data?.length ? (
            <p className="muted">No entries yet.</p>
          ) : (
            <ul className="books-log">
              {log.data.map((l) => (
                <li key={l.id} className={l.level === 'error' ? 'err' : ''}>
                  <span className="muted small">{dt(l.created_at)}</span> <Badge tone={l.level === 'error' ? 'red' : 'gray'}>{l.level === 'error' ? "Error" : 'Info'}</Badge> {l.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {edit && <ConnectModal provider={edit} state={s} onClose={() => setEdit(null)} onSaved={reload} />}
      {backfill && <BackfillModal onClose={() => setBackfill(false)} onDone={reload} />}
    </div>
  );
}

function ConnectModal({ provider, state, onClose, onSaved }: { provider: Provider; state: Json; onClose: () => void; onSaved: () => void }) {
  const def = (state.providers as Json[]).find((p) => p.key === provider)!;
  const same = state.provider === provider && state.connected;
  const [key, setKey] = useState('');
  const [o, setO] = useState<Json>(same ? state.options : { ...state.options, contact_match: 'auto' });
  const [enabled, setEnabled] = useState<boolean>(same ? state.enabled : true);
  const [busy, setBusy] = useState(false);
  useEffect(() => setKey(''), [provider]);
  const set = (k: string, v: unknown) => setO({ ...o, [k]: v });
  const save = async (test: boolean) => {
    setBusy(true);
    const r = await act(() => api.put('/api/books-sync', { provider, enabled, options: o, ...(key ? { api_key: key } : {}) }), test ? undefined : "Saved");
    if (r && test) await act(() => api.post('/api/books-sync/test'), 'Connection successful');
    setBusy(false);
    onSaved();
    if (r) onClose();
  };
  return (
    <Modal
      title={`Connect ${def.name}`}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn secondary" disabled={busy || (!same && !key)} onClick={() => save(false)}>
            Save
          </button>
          <button className="btn" disabled={busy || (!same && !key)} onClick={() => save(true)}>
            Save & test
          </button>
        </>
      }
    >
      <div className="books-form" data-tour="books-connect">
        <Field label={def.key_label} hint={def.key_help}>
          <Input type="password" autoComplete="off" value={key} onChange={setKey} placeholder={same ? `•••••••• saved (${state.hint})` : 'Paste API key'} />
        </Field>
        <Check checked={enabled} onChange={setEnabled} label="Sync automatically (off = paused; nothing will sync)" />
        <h4>Mapping</h4>
        <div className="grid2">
          <Field label="Accounting customer" hint="Uses the saved link first, then customer number, then email. If no match is found, a customer is created.">
            <Select value={o.contact_match} onChange={(v) => set('contact_match', v)} options={provider === 'lexware' ? [['auto', 'Match or create customer'], ['collective', 'Collective customer (no customer data)']] : [['auto', 'Match or create customer']]} />
          </Field>
          <Field label="Custom field with customer number" hint="Key of the custom contact field (the migration fills customer_number)">
            <Input value={o.customer_number_field} onChange={(v) => set('customer_number_field', v)} placeholder="customer_number" />
          </Field>
          {provider === 'lexware' && (
            <Field label="Posting category (ID)" hint="Default: Income. Other IDs are returned by GET /v1/posting-categories.">
              <Input value={o.category_id} onChange={(v) => set('category_id', v)} />
            </Field>
          )}
          {provider === 'sevdesk' && (
            <>
            <Field label="Contact person (sevDesk user ID)" hint="Leave blank to set automatically during the test">
                <Input value={o.sev_user_id} onChange={(v) => set('sev_user_id', v)} />
              </Field>
            <Field label="Line item unit (ID)" hint="1 = item">
                <Input value={o.unity_id} onChange={(v) => set('unity_id', v)} />
              </Field>
            </>
          )}
        </div>
        <Check checked={!!o.push_credit_notes} onChange={(v) => set('push_credit_notes', v)} label="Sync credit notes and cancellation invoices" />
        <Check checked={!!o.pull_payments} onChange={(v) => set('pull_payments', v)} label="Sync incoming payments and record them here (every 2 hours)" />
        {provider === 'lexware' && <Check checked={!!o.attach_pdf} onChange={(v) => set('attach_pdf', v)} label="Attach the invoice PDF to the record" />}
        {provider === 'sevdesk' && <Check checked={!!o.mark_sent} onChange={(v) => set('mark_sent', v)} label="Mark as sent in sevDesk (nothing is actually sent)" />}
        <p className="muted small">Only finalized records are synced, never twice. Each invoice gets one job, and the invoice number is checked before creating a record.</p>
      </div>
    </Modal>
  );
}

function BackfillModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [since, setSince] = useState(`${new Date().getFullYear()}-01-01`);
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title="Sync older invoices"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn"
            disabled={busy || !/^\d{4}-\d\d-\d\d$/.test(since)}
            onClick={async () => {
              setBusy(true);
              const r = await act(() => api.post<Json>('/api/books-sync/backfill', { since }));
              setBusy(false);
              if (r) {
                onDone();
                onClose();
              }
            }}
          >
            Sync
          </button>
        </>
      }
    >
      <Field label="Invoice date from" hint="Finalized invoices from this date that are not linked yet (up to 200 at a time).">
        <Input type="date" value={since} onChange={setSince} />
      </Field>
    </Modal>
  );
}
