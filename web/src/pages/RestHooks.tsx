import { useEffect, useState } from 'react';
import { api, dt } from '../api';
import { Icon } from '../icons';
import { act, Badge, CodeBox, confirmAsk, Empty, Field, Input, Modal, pressable, Select, Spinner, useLoad } from '../ui';
import { MoreFields } from '../areas/fields';

/** Settings → API & Webhooks: REST hook subscriptions (Zapier/Make/n8n) and the delivery log. */

const SOURCE: Record<string, string> = { zapier: 'Zapier', make: 'Make', n8n: 'n8n', api: 'API' };
const HOOK_STATUS: Record<string, [string, 'green' | 'gray' | 'red']> = { active: ['Active', 'green'], paused: ['Paused', 'gray'], disabled: ['Disabled', 'red'] };
const DELIVERY: Record<string, [string, 'green' | 'yellow' | 'red' | 'gray' | 'blue']> = {
  success: ['Delivered', 'green'],
  retrying: ['Retrying', 'yellow'],
  pending: ['Pending', 'blue'],
  failed: ['Failed', 'red'],
  gone: ['410 Gone', 'red'],
  cancelled: ['Canceled', 'gray'],
};

function NewHook({ triggers, onClose, onDone }: { triggers: any[]; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState<any>({ event: 'contact.created', target_url: '', label: '', filters: {} });
  const t = triggers.find((x) => x.key === f.event);
  const save = async () => {
    const r = await act(() => api.post('/api/hooks', { ...f, source: 'api' }), 'Subscription created');
    if (r) onDone();
  };
  return (
    <Modal
      title="New subscription"
      onClose={onClose}
      footer={
        <button className="btn" disabled={!f.target_url} onClick={save}>
          Subscribe
        </button>
      }
    >
      <p className="muted small" style={{ marginTop: 0 }}>
        Zapier, Make, and n8n create their own subscriptions. Enter a custom URL here to add one manually.
      </p>
      <Field label="Trigger">
        <Select value={f.event} onChange={(v) => setF({ ...f, event: v, filters: {} })} options={triggers.map((x) => [x.key, x.label])} />
      </Field>
      {t && <p className="muted small">{t.description}</p>}
      <Field label="Target URL">
        <Input value={f.target_url} onChange={(v) => setF({ ...f, target_url: v })} placeholder="https://…" autoFocus />
      </Field>
      <MoreFields id="resthook-new" label="Filters and label">
        {(t?.filters ?? []).map((flt: any) => (
          <Field key={flt.key} label={flt.label}>
            <Input value={f.filters[flt.key] ?? ''} onChange={(v) => setF({ ...f, filters: { ...f.filters, [flt.key]: v } })} />
          </Field>
        ))}
        <Field label="Label (optional)">
          <Input value={f.label} onChange={(v) => setF({ ...f, label: v })} />
        </Field>
      </MoreFields>
    </Modal>
  );
}

function DeliveryDetail({ id, onClose, onChange }: { id: string; onClose: () => void; onChange: () => void }) {
  const d = useLoad(() => api.get(`/api/hooks/deliveries/${id}`), [id]);
  const [busy, setBusy] = useState(false);
  const retry = async () => {
    setBusy(true);
    const r = await act(() => api.post(`/api/hooks/deliveries/${id}/retry`, {}), 'Sent again');
    setBusy(false);
    if (r) (d.setData(r), onChange());
  };
  const x = d.data;
  return (
    <Modal
      title="Delivery"
      wide
      onClose={onClose}
      footer={
        x && x.status !== 'pending' ? (
          <button className="btn" disabled={busy} onClick={retry}>
            <Icon name="refresh" /> Send again
          </button>
        ) : undefined
      }
    >
      {!x ? (
        <Spinner />
      ) : (
        <>
          <div className="hook-facts">
            <div>
              <span className="muted small">Status</span>
              <Badge tone={DELIVERY[x.status]?.[1] ?? 'gray'}>{DELIVERY[x.status]?.[0] ?? x.status}</Badge>
            </div>
            <div>
              <span className="muted small">Trigger</span>
              <code>{x.event}</code>
            </div>
            <div>
              <span className="muted small">Attempts</span>
              {x.attempts}
            </div>
            <div>
              <span className="muted small">HTTP</span>
              {x.response_status ?? '–'}
            </div>
            <div>
              <span className="muted small">Duration</span>
              {x.duration_ms != null ? `${x.duration_ms} ms` : '–'}
            </div>
            <div>
              <span className="muted small">Next attempt</span>
              {x.next_attempt_at ? dt(x.next_attempt_at) : '–'}
            </div>
          </div>
          <p className="small mono hook-url">{x.target_url}</p>
          {x.error && <p className="hook-error">{x.error}</p>}
          <h3 className="integ-h">Payload</h3>
          <pre className="hook-pre">{JSON.stringify(x.payload, null, 2)}</pre>
          {x.response_body ? (
            <>
              <h3 className="integ-h">Response</h3>
              <pre className="hook-pre">{x.response_body}</pre>
            </>
          ) : null}
        </>
      )}
    </Modal>
  );
}

export function RestHooksPanel() {
  const triggers = useLoad(() => api.get<any[]>('/api/hooks/triggers'), []);
  const hooks = useLoad(() => api.get<any[]>('/api/hooks'), []);
  const [status, setStatus] = useState('');
  const [limit, setLimit] = useState(25);
  const log = useLoad(() => api.get<any>(`/api/hooks/deliveries?limit=${limit}${status ? `&status=${status}` : ''}`), [status, limit]);
  const [adding, setAdding] = useState(false);
  const [detail, setDetail] = useState('');
  useEffect(() => {
    // Keep the log fresh while retries are pending.
    if (!log.data?.deliveries?.some((d: any) => d.status === 'retrying' || d.status === 'pending')) return;
    const timer = setInterval(() => void log.reload(), 15_000);
    return () => clearInterval(timer);
  }, [log.data]);
  const reloadAll = () => (hooks.reload(), log.reload());
  const counts = log.data?.counts_7d ?? {};
  return (
    <div className="rest-hooks">
      <div className="card" data-tour="rest-hooks">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>REST hooks: Zapier, Make & n8n</h2>
          <div className="row" style={{ gap: 6 }}>
            <a className="btn small secondary" data-tour="rest-hooks-docs" href="/api/docs.html" target="_blank" rel="noopener">
              API reference <Icon name="external" size={13} />
            </a>
            <button className="btn small" onClick={() => setAdding(true)} disabled={!triggers.data}>
              + Subscription
            </button>
          </div>
        </div>
        <p className="muted small">
          Instant triggers for automation tools: <code>POST /api/hooks</code> creates a subscription; <code>DELETE /api/hooks/:id</code> unsubscribes. Each delivery includes <code>x-pghl-signature = sha256(secret + body)</code>. Failed deliveries are retried up to 6 times; a subscription is disabled after three
          responses with status 410.
        </p>
        {!hooks.data ? (
          <Spinner />
        ) : hooks.data.length ? (
          <div className="table-wrap">
            <table className="t hook-table">
              <thead>
                <tr>
                  <th>Trigger</th>
                  <th>Target</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {hooks.data.map((h) => (
                  <tr key={h.id}>
                    <td>
                      <strong>{h.trigger_label}</strong>
                      {h.label && <div className="small">{h.label}</div>}
                      {Object.keys(h.filters ?? {}).length > 0 && (
                        <div className="muted small">
                          {Object.entries(h.filters)
                            .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
                            .join(' · ')}
                        </div>
                      )}
                    </td>
                    <td>
                      <Badge tone="purple">{SOURCE[h.source] ?? h.source}</Badge> <span className="mono small hook-url">{h.target_url}</span>
                    </td>
                    <td>
                      <Badge tone={HOOK_STATUS[h.status]?.[1] ?? 'gray'}>{HOOK_STATUS[h.status]?.[0] ?? h.status}</Badge>
                      <div className="muted small">{h.disabled_reason || h.last_status || 'Nothing sent yet'}</div>
                    </td>
                    <td className="hook-btns">
                      <button className="btn small secondary" onClick={() => act(() => api.post(`/api/hooks/${h.id}/test`, {}), 'Sample sent').then(reloadAll)}>
                        Test
                      </button>
                      {h.status === 'active' ? (
                        <button className="btn small ghost" onClick={() => act(() => api.patch(`/api/hooks/${h.id}`, { status: 'paused' })).then(reloadAll)}>
                          Pause
                        </button>
                      ) : (
                        <button className="btn small ghost" onClick={() => act(() => api.patch(`/api/hooks/${h.id}`, { status: 'active' }), 'Reactivated').then(reloadAll)}>
                          Activate
                        </button>
                      )}
                      <button className="btn small ghost" aria-label="Delete subscription" onClick={() => confirmAsk('Delete this subscription? The tool will no longer receive events.') && act(() => api.del(`/api/hooks/${h.id}`)).then(reloadAll)}>
                        <Icon name="trash" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>No subscriptions yet. Connect Zapier, Make, or n8n with an API key, or create a subscription here.</Empty>
        )}
      </div>

      <div className="card" data-tour="rest-hooks-log">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>Delivery log</h2>
          <div className="row" style={{ gap: 6, alignItems: 'center' }}>
            <span className="muted small hook-counts">
              Last 7 days: {counts.success ?? 0} delivered · {counts.retrying ?? 0} retrying · {(counts.failed ?? 0) + (counts.gone ?? 0)} failed
            </span>
            <div style={{ width: 180 }}>
              <Select value={status} onChange={setStatus} placeholder="All statuses" options={Object.entries(DELIVERY).map(([k, [l]]) => [k, l])} />
            </div>
            <button className="btn small secondary" onClick={() => log.reload()} aria-label="Refresh">
              <Icon name="refresh" />
            </button>
          </div>
        </div>
        {!log.data ? (
          <Spinner />
        ) : log.data.deliveries.length ? (
          <>
            <div className="table-wrap">
              <table className="t hook-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Trigger</th>
                    <th>Target</th>
                    <th>Status</th>
                    <th className="num">Attempts</th>
                    <th className="num">HTTP</th>
                  </tr>
                </thead>
                <tbody>
                  {log.data.deliveries.map((d: any) => (
                    <tr key={d.id} className="click" {...pressable(() => setDetail(d.id))}>
                      <td className="nowrap">{dt(d.created_at)}</td>
                      <td>
                        <code>{d.event}</code>
                      </td>
                      <td className="mono small hook-url">{d.target_url}</td>
                      <td>
                        <Badge tone={DELIVERY[d.status]?.[1] ?? 'gray'}>{DELIVERY[d.status]?.[0] ?? d.status}</Badge>
                        {d.error && <div className="muted small">{d.error}</div>}
                      </td>
                      <td className="num">{d.attempts}</td>
                      <td className="num">{d.response_status ?? '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {log.data.total > log.data.deliveries.length && (
              <p style={{ textAlign: 'center' }}>
                <button className="btn small secondary" onClick={() => setLimit(Math.min(200, limit + 50))}>
                  Load more ({log.data.deliveries.length} of {log.data.total})
                </button>
              </p>
            )}
          </>
        ) : (
          <Empty>No deliveries{status ? ` with status ${DELIVERY[status]?.[0] ?? status}` : ''} yet.</Empty>
        )}
      </div>
      {adding && triggers.data && <NewHook triggers={triggers.data} onClose={() => setAdding(false)} onDone={() => (setAdding(false), reloadAll())} />}
      {detail && <DeliveryDetail id={detail} onClose={() => setDetail('')} onChange={reloadAll} />}
      <ApiQuickRef />
    </div>
  );
}

function ApiQuickRef() {
  const origin = location.origin;
  return (
    <div className="card" data-tour="api-quickref">
      <h2>Quick start</h2>
      <p className="muted small" style={{ marginTop: 0 }}>
        Ready-made integrations are in the repository under <code>integrations/zapier</code>, <code>integrations/make</code>, and <code>integrations/n8n</code>. OpenAPI spec for Postman, Insomnia, or n8n:
      </p>
      <CodeBox text={`${origin}/api/openapi.json`} />
      <pre className="hook-pre" style={{ marginTop: 10 }}>{`curl -X POST ${origin}/api/hooks \\
  -H "Authorization: Bearer pghl_…" -H 'content-type: application/json' \\
  -d '{"target_url":"https://example.com/hook","event":"opportunity.won"}'`}</pre>
    </div>
  );
}
