import { useState } from 'react';
import { ago, api, d, money } from '../api';
import { Icon } from '../icons';
import { Badge, Check, CodeBox, Copy, Empty, Field, Input, Modal, Select, Spinner, Stat, Tabs, Textarea, act, confirmAsk, useLoad } from '../ui';
import { MoreFields } from '../areas/fields';
import { SAAS_STATUS } from './SaasBilling';
import { SortableGrid } from '../sortable/Sortable';

/**
 * Agentur → SaaS: sell sub-accounts to your own customers. Overview (MRR, statuses, churn,
 * renewals), plans (areas, limits, prices synced to Stripe), customer accounts (assign/change
 * plans with or without Stripe) and settings (agency Stripe, signup page, rebilling).
 */

const LIMIT_LABELS: [string, string][] = [
  ['contacts', "Contacts"],
  ['users', 'Users'],
  ['funnels', "Funnels & websites"],
  ['courses', "Courses"],
  ['emails', 'Emails / month'],
  ['sms', 'SMS / month'],
  ['ai', 'AI calls / month'],
];
const USAGE: [string, string][] = [
  ['emails', 'Emails'],
  ['sms', 'SMS'],
  ['ai', 'AI calls'],
];
const EVENT_LABEL: Record<string, string> = {
  signup: 'New signup',
  subscribed: 'Subscription started',
  plan_assigned: 'Plan assigned',
  plan_changed: 'Plan changed',
  plan_removed: 'Plan removed',
  past_due: 'Payment overdue',
  paused: "Paused",
  reactivated: 'Reactivated',
  active: "Active",
  trialing: 'Trial',
  canceled: "Ended",
  cancel_scheduled: 'Cancellation scheduled',
  cancel_undone: 'Cancellation undone',
  usage_billed: 'Overage billed',
  checkout_link: 'Payment link created',
  invite_accepted: 'Login set up',
  mail_failed: 'Email failed',
  snapshot_failed: 'Snapshot failed',
};

export function StatusBadge({ status }: { status?: string | null }) {
  if (!status) return <Badge>No plan</Badge>;
  const [label, tone] = SAAS_STATUS[status] ?? [status, 'gray'];
  return <Badge tone={tone}>{label}</Badge>;
}

const euros = (cents: number) => (cents ? String(cents / 100) : '');

// --- overview -------------------------------------------------------------------------

function Overview({ goSettings }: { goSettings: () => void }) {
  const o = useLoad(() => api.get('/api/saas/overview'), []);
  const x = o.data;
  if (!x) return <Spinner />;
  const cur = x.currency;
  const maxMrr = Math.max(1, ...x.plans.map((p: any) => p.mrr_cents));
  return (
    <>
      {!x.stripe_connected && (
        <div className="notice-warn">
          Agency Stripe is not connected yet. Plans can only be assigned without Stripe.{' '}
          <a href="#" onClick={(e) => (e.preventDefault(), goSettings())}>
            Set up now
          </a>
        </div>
      )}
      <SortableGrid id="saas.stats" className="stats">
        <Stat label="MRR" value={money(x.mrr_cents, cur)} sub={`ARR ${money(x.arr_cents, cur)}`} />
        <Stat label="Active subscriptions" value={x.counts.active} sub={`${x.new_30d} new in 30 days`} />
        <Stat label="Trial" value={x.counts.trialing} sub="no revenue yet" />
        <Stat label="Payment overdue" value={x.counts.past_due + x.counts.paused} sub={`${x.counts.paused} paused`} />
        <Stat label="Churn (30 days)" value={`${x.churn.rate_percent} %`} sub={`${x.churn.lost_30d} ended`} />
      </SortableGrid>
      <SortableGrid id="saas.cards" className="grid2 saas-grid">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Subscriptions by plan</h3>
          {x.plans.length ? (
            <table className="t saas-plan-table">
              <thead>
                <tr>
                  <th>Plan</th>
                  <th>Accounts</th>
                  <th>MRR</th>
                </tr>
              </thead>
              <tbody>
                {x.plans.map((p: any) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td>
                      {p.count}
                      {p.trialing ? <span className="muted small"> ({p.trialing} Test)</span> : null}
                    </td>
                    <td style={{ width: '45%' }}>
                      <div className="saas-mrr" title={`${p.name}: ${money(p.mrr_cents, cur)} per month`}>
                        <div className="saas-mrr-track">
                          <div className="saas-mrr-bar" style={{ width: `${Math.max(p.mrr_cents ? 3 : 0, Math.round((p.mrr_cents / maxMrr) * 100))}%` }} />
                        </div>
                        <span>{money(p.mrr_cents, cur)}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>No plans yet.</Empty>
          )}
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Upcoming renewals (30 days)</h3>
          {x.renewals.length ? (
            <table className="t">
              <tbody>
                {x.renewals.map((r: any) => (
                  <tr key={r.location_id}>
                    <td className="nowrap">{d(r.date)}</td>
                    <td>
                      {r.name}
                      <div className="muted small">
                        {r.plan} · {r.interval === 'year' ? 'yearly' : 'monthly'}
                      </div>
                    </td>
                    <td className="nowrap">{money(r.amount_cents, r.currency)}</td>
                    <td>{r.ends ? <Badge tone="yellow">endet</Badge> : <StatusBadge status={r.status} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>No renewals in the next 30 days.</Empty>
          )}
        </div>
      </SortableGrid>
      <div className="card" style={{ marginTop: 14 }}>
        <h3 style={{ marginTop: 0 }}>Recent events</h3>
        {x.events.length ? (
          <ul className="saas-events">
            {x.events.map((e: any) => (
              <li key={e.id}>
                <span className="muted small nowrap">{ago(e.at)}</span>
                <strong>{EVENT_LABEL[e.type] ?? e.type}</strong>
                <span>{e.location_name ?? '–'}</span>
                <span className="muted small">{e.detail}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Nothing has happened yet.</Empty>
        )}
      </div>
    </>
  );
}

// --- plans ----------------------------------------------------------------------------

function PlanEditor({ plan, settings, onClose, onSaved }: { plan?: any; settings: any; onClose: () => void; onSaved: () => void }) {
  const perms = useLoad(() => api.get<Record<string, string>>('/api/permissions'), []);
  const snaps = useLoad(() => api.get<any[]>('/api/snapshots'), []);
  const [f, setF] = useState<any>(() => ({
    name: plan?.name ?? '',
    description: plan?.description ?? '',
    price_month: euros(plan?.price_month_cents ?? 0),
    price_year: euros(plan?.price_year_cents ?? 0),
    trial_days: String(plan?.trial_days ?? 14),
    snapshot_id: plan?.snapshot_id ?? '',
    public: plan ? !!plan.public : true,
    active: plan ? !!plan.active : true,
    sort: String(plan?.sort ?? 0),
    features: plan?.features ?? ['dashboard', 'conversations', 'calendars', 'contacts', 'opportunities', 'funnels', 'forms', 'settings'],
    limits: Object.fromEntries(LIMIT_LABELS.map(([k]) => [k, plan?.limits?.[k] ?? ''])),
    overage: { emails: 'block', sms: 'block', ai: 'block', ...(plan?.overage ?? {}) },
    markup_percent: plan?.markup_percent ?? '',
  }));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const body = { ...f, trial_days: Number(f.trial_days || 0), sort: Number(f.sort || 0), markup_percent: f.markup_percent === '' ? null : Number(f.markup_percent) };
    const r = await act(() => (plan ? api.patch(`/api/saas/plans/${plan.id}`, body) : api.post('/api/saas/plans', body)), 'Plan saved');
    setBusy(false);
    if (r) onSaved();
  };
  const markup = f.markup_percent === '' ? settings.markup_percent : Number(f.markup_percent);
  const resale = (k: string) => {
    const c = (settings.unit_cost?.[k] ?? 0) * (1 + markup / 100);
    return c >= 1 ? `${c.toFixed(2)} cents` : `${(c * 10).toFixed(2)} € per 1,000`;
  };
  return (
    <Modal
      title={plan ? `Tarif „${plan.name}“` : 'New plan'}
      onClose={onClose}
      wide
      footer={
        <button className="btn" disabled={busy || !f.name} onClick={save}>
          Save{settings.connected ? ' & sync with Stripe' : ''}
        </button>
      }
    >
      <Field label="Name *">
        <Input value={f.name} onChange={(v) => setF({ ...f, name: v })} autoFocus placeholder="z. B. Starter" />
      </Field>
      <Field label="Description" hint="Shown below the price on the signup page">
        <Textarea value={f.description} onChange={(v) => setF({ ...f, description: v })} rows={2} />
      </Field>
      <div className="grid3">
        <Field label="Price per month (€)" hint="leave blank for no monthly price">
          <Input value={f.price_month} onChange={(v) => setF({ ...f, price_month: v })} inputMode="decimal" placeholder="49" />
        </Field>
        <Field label="Yearly price (€)" hint="leave blank for no yearly price">
          <Input value={f.price_year} onChange={(v) => setF({ ...f, price_year: v })} inputMode="decimal" placeholder="490" />
        </Field>
        <Field label="Trial (days)" hint="0 = sofort zahlen">
          <Input type="number" min={0} max={365} value={f.trial_days} onChange={(v) => setF({ ...f, trial_days: v })} />
        </Field>
      </div>
      <div className="actions">
        <Check checked={f.public} onChange={(v) => setF({ ...f, public: v })} label="Show on signup page (otherwise available only through ?plan=…)" />
        <Check checked={f.active} onChange={(v) => setF({ ...f, active: v })} label="Active (available for booking)" />
      </div>

      <h4>Plan features</h4>
      {perms.data ? (
        <div className="grid3">
          {Object.entries(perms.data).map(([k, label]) => (
            <Check key={k} checked={k === 'settings' || f.features.includes(k)} onChange={(on) => k !== 'settings' && setF({ ...f, features: on ? [...f.features, k] : f.features.filter((x: string) => x !== k) })} label={k === 'settings' ? `${label} (immer)` : label} />
          ))}
        </div>
      ) : (
        <Spinner />
      )}

      <MoreFields id="saas-plan-limits" label="Snapshot, limits, and overages" values={[f.snapshot_id, Object.values(f.limits).some((x) => x !== '' && x != null), Object.values(f.overage).includes('bill'), f.markup_percent]}>
      <Field label="Snapshot for new accounts" hint="Starter setup (websites, forms, workflows, etc.); leave blank to use the default from settings">
        <Select value={f.snapshot_id} onChange={(v) => setF({ ...f, snapshot_id: v })} options={(snaps.data ?? []).map((s) => [s.id, s.name] as [string, string])} placeholder="Default" />
      </Field>
      <h4>Limits</h4>
      <p className="muted small" style={{ marginTop: 0 }}>
        Leave blank for unlimited. Contacts, users, funnels, and courses are checked when created; email, SMS, and AI calls are counted per calendar month.
      </p>
      <div className="grid3">
        {LIMIT_LABELS.map(([k, label]) => (
          <Field key={k} label={label}>
            <Input type="number" min={0} value={f.limits[k]} onChange={(v) => setF({ ...f, limits: { ...f.limits, [k]: v } })} placeholder="unlimited" />
          </Field>
        ))}
      </div>

      <h4>Overages (email, SMS, AI)</h4>
      <div className="grid3">
        {USAGE.map(([k, label]) => (
          <Field key={k} label={`${label} over the limit`} hint={f.overage[k] === 'bill' ? `Customer pays ${resale(k)} per unit` : undefined}>
            <Select value={f.overage[k]} onChange={(v) => setF({ ...f, overage: { ...f.overage, [k]: v } })} options={[['block', 'Block'], ['bill', 'Bill through Stripe']]} />
          </Field>
        ))}
      </div>
      <Field label="Markup on your costs (%)" hint={`leave blank for the default (${settings.markup_percent}%). Unit costs are listed in settings.`}>
        <Input type="number" min={0} value={f.markup_percent} onChange={(v) => setF({ ...f, markup_percent: v })} placeholder={String(settings.markup_percent)} />
      </Field>
      </MoreFields>
    </Modal>
  );
}

function Plans({ settings }: { settings: any }) {
  const plans = useLoad(() => api.get<any[]>('/api/saas/plans'), []);
  const [edit, setEdit] = useState<any>(null);
  if (!plans.data) return <Spinner />;
  return (
    <>
      <div className="actions" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <p className="muted" style={{ margin: 0 }}>
          Plans determine which features a customer account can access and how much they can use. Prices are added to your Stripe account as products and prices.
        </p>
        <button className="btn" onClick={() => setEdit({})}>
          + New plan
        </button>
      </div>
      {plans.data.length ? (
        <div className="saas-plans">
          {plans.data.map((p) => (
            <div key={p.id} className={`card saas-plan-card${p.active ? '' : ' off'}`}>
              <div className="saas-plan-top">
                <h3>{p.name}</h3>
                <span>
                  {!p.active && <Badge>inactive</Badge>} {!p.public && <Badge tone="purple">Hidden</Badge>}
                </span>
              </div>
              <div className="saas-price">
                {p.free ? 'Free' : p.price_month_cents ? money(p.price_month_cents, p.currency) : money(p.price_year_cents, p.currency)}
                {!p.free && <span className="muted"> / {p.price_month_cents ? 'month' : 'year'}</span>}
              </div>
              <div className="muted small">
                {p.price_month_cents && p.price_year_cents ? `or ${money(p.price_year_cents, p.currency)} / year · ` : ''}
                {p.trial_days ? `${p.trial_days}-day trial` : 'no trial'}
              </div>
              <ul className="saas-limits">
                {LIMIT_LABELS.filter(([k]) => p.limits?.[k] !== undefined && p.limits?.[k] !== null).map(([k, label]) => (
                  <li key={k}>
                    {Number(p.limits[k]).toLocaleString('en-GB')} {label}
                    {USAGE.some(([u]) => u === k) && p.overage?.[k] === 'bill' ? ' (+ overage)' : ''}
                  </li>
                ))}
                <li>{p.features.length - 1} features</li>
              </ul>
              <div className="saas-plan-foot">
                <span className="muted small">
                  {p.subscribers} {p.subscribers === 1 ? 'Account' : 'Accounts'} ·{' '}
                  {p.sync_error ? (
                    <span title={p.sync_error} style={{ color: 'var(--red)' }}>
                      Stripe error
                    </span>
                  ) : p.stripe_product_id ? (
                    'Synced with Stripe'
                  ) : settings.connected ? (
                    'Not synced yet'
                  ) : (
                    'Without Stripe'
                  )}
                </span>
                <span className="actions">
                  {settings.connected && (
                    <button className="btn small ghost" title="Sync with Stripe" onClick={() => act(() => api.post(`/api/saas/plans/${p.id}/sync`), 'Synced').then(() => plans.reload())}>
                      <Icon name="refresh" size={14} />
                    </button>
                  )}
                  <button className="btn small secondary" onClick={() => setEdit(p)}>
                    Edit
                  </button>
                  {!p.subscribers && (
                    <button className="btn small ghost" title="Delete" onClick={() => confirmAsk(`Delete plan “${p.name}”?`) && act(() => api.del(`/api/saas/plans/${p.id}`), "Deleted").then(() => plans.reload())}>
                      <Icon name="trash" size={14} />
                    </button>
                  )}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty action={<button className="btn" onClick={() => setEdit({})}>Create your first plan</button>}>No plans yet.</Empty>
      )}
      {edit && (
        <PlanEditor
          plan={edit.id ? edit : undefined}
          settings={settings}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            void plans.reload();
          }}
        />
      )}
    </>
  );
}

// --- accounts ---------------------------------------------------------------------------

function AccountEditor({ row, plans, onClose, onSaved }: { row: any; plans: any[]; onClose: () => void; onSaved: () => void }) {
  const sub = row.subscription;
  const stripeLive = sub?.billing === 'stripe' && sub.stripe_subscription && sub.status !== 'canceled';
  const [f, setF] = useState({ plan_id: sub?.plan_id ?? plans[0]?.id ?? '', interval: sub?.interval ?? 'month', status: sub?.billing === 'manual' ? sub.status : 'active', mode: 'manual', email: '' });
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<any>, ok: string, close = true) => {
    setBusy(true);
    const r = await act(fn, ok);
    setBusy(false);
    if (r && close) onSaved();
    return r;
  };
  const plan = plans.find((p) => p.id === f.plan_id);
  const intervals: string[] = plan?.intervals ?? ['month'];
  const iv = intervals.includes(f.interval) ? f.interval : intervals[0];
  return (
    <Modal title={`Plan – ${row.name}`} onClose={onClose}>
      {sub && (
        <p>
          Current plan: <strong>{row.plan?.name}</strong> <StatusBadge status={sub.status} /> {sub.billing === 'stripe' ? <Badge tone="blue">Stripe</Badge> : <Badge>Without Stripe</Badge>}
          {sub.cancel_at_period_end ? <Badge tone="yellow">endet {d(sub.current_period_end)}</Badge> : null}
        </p>
      )}
      <div className="grid2">
        <Field label="Plan">
          <Select value={f.plan_id} onChange={(v) => setF({ ...f, plan_id: v })} options={plans.map((p) => [p.id, p.name] as [string, string])} />
        </Field>
        <Field label="Billing interval">
          <Select value={iv} onChange={(v) => setF({ ...f, interval: v })} options={intervals.map((i) => [i, i === 'year' ? 'yearly' : 'monthly'] as [string, string])} />
        </Field>
      </div>
      {stripeLive ? (
        <>
          <p className="muted small">Managed by Stripe: changing the plan updates the Stripe subscription (with prorated billing). Stripe provides the status.</p>
          <div className="actions">
            <button className="btn" disabled={busy} onClick={() => run(() => api.put(`/api/saas/locations/${row.location_id}`, { plan_id: f.plan_id, interval: iv }), 'Plan changed')}>
              Change plan
            </button>
            {sub.cancel_at_period_end ? (
              <button className="btn secondary" disabled={busy} onClick={() => run(() => api.post(`/api/saas/locations/${row.location_id}/cancel`, { undo: true }), 'Cancellation undone')}>
                Undo cancellation
              </button>
            ) : (
              <button className="btn secondary" disabled={busy} onClick={() => confirmAsk('Cancel at the end of the billing period?') && run(() => api.post(`/api/saas/locations/${row.location_id}/cancel`, {}), 'Canceled')}>
                Cancel at period end
              </button>
            )}
            <button className="btn ghost" disabled={busy} onClick={() => confirmAsk('End subscription now? The account will become read-only.') && run(() => api.post(`/api/saas/locations/${row.location_id}/cancel`, { now: true }), "Ended")}>
              End now
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="actions" style={{ margin: '4px 0 10px' }}>
            <label className="check">
              <input type="radio" checked={f.mode === 'manual'} onChange={() => setF({ ...f, mode: 'manual' })} /> Assign without Stripe
            </label>
            <label className="check">
              <input type="radio" checked={f.mode === 'stripe'} onChange={() => setF({ ...f, mode: 'stripe' })} /> Send Stripe payment link to customer
            </label>
          </div>
          {f.mode === 'manual' ? (
            <>
              <Field label="Status" hint="For example, “paused” makes the account read-only">
                <Select value={f.status} onChange={(v) => setF({ ...f, status: v })} options={Object.entries(SAAS_STATUS).map(([k, [l]]) => [k, l] as [string, string])} />
              </Field>
              <div className="actions">
                <button className="btn" disabled={busy || !f.plan_id} onClick={() => run(() => api.put(`/api/saas/locations/${row.location_id}`, { plan_id: f.plan_id, interval: iv, status: f.status }), 'Plan saved')}>
                  Save
                </button>
                {sub && (
                  <button className="btn ghost" disabled={busy} onClick={() => confirmAsk('Remove plan? No limits will apply.') && run(() => api.del(`/api/saas/locations/${row.location_id}`), 'Plan removed')}>
                    Remove plan
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <Field label="Customer email" hint="Prefills Stripe Checkout">
                <Input type="email" value={f.email} onChange={(v) => setF({ ...f, email: v })} placeholder="kunde@firma.de" />
              </Field>
              <button
                className="btn"
                disabled={busy || !f.plan_id}
                onClick={async () => {
                  const r = await run(() => api.post(`/api/saas/locations/${row.location_id}/checkout`, { plan_id: f.plan_id, interval: iv, email: f.email }), "Link created", false);
                  if (r?.url) setLink(r.url);
                }}
              >
                Create payment link
              </button>
              {link && (
                <div style={{ marginTop: 10 }}>
                  <CodeBox text={link} />
                  <p className="muted small">Send the link to the customer. Once they pay, the subscription will be managed by Stripe and will appear here.</p>
                </div>
              )}
            </>
          )}
        </>
      )}
    </Modal>
  );
}

function Accounts() {
  const rows = useLoad(() => api.get<any[]>('/api/saas/locations'), []);
  const plans = useLoad(() => api.get<any[]>('/api/saas/plans'), []);
  const signups = useLoad(() => api.get<any[]>('/api/saas/signups'), []);
  const [edit, setEdit] = useState<any>(null);
  const [q, setQ] = useState('');
  if (!rows.data || !plans.data) return <Spinner />;
  const list = rows.data.filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <div className="actions" style={{ marginBottom: 12 }}>
        <Input value={q} onChange={setQ} placeholder="Search sub-account…" style={{ maxWidth: 280 }} />
        <span className="muted small">Usage: current month</span>
      </div>
      <div className="table-wrap">
        <table className="t">
          <thead>
            <tr>
              <th>Sub-account</th>
              <th>Plan</th>
              <th>Status</th>
              <th>Renewal</th>
              <th>E-Mails</th>
              <th>SMS</th>
              <th>AI</th>
              <th>MRR</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((r) => {
              const lim = (k: string) => (r.limits?.[k] === null || r.limits?.[k] === undefined ? '' : ` / ${Number(r.limits[k]).toLocaleString('en-GB')}`);
              return (
                <tr key={r.location_id}>
                  <td>{r.name}</td>
                  <td>
                    {r.plan?.name ?? <span className="muted">–</span>}
                    {r.subscription && <div className="muted small">{r.subscription.billing === 'stripe' ? 'Stripe' : 'Without Stripe'} · {r.subscription.interval === 'year' ? 'yearly' : 'monthly'}</div>}
                  </td>
                  <td>
                    {r.subscription ? <StatusBadge status={r.subscription.status} /> : <span className="muted">–</span>} {r.subscription?.cancel_at_period_end ? <Badge tone="yellow">Canceled</Badge> : null}
                  </td>
                  <td className="nowrap">{r.subscription?.current_period_end ? d(r.subscription.current_period_end) : '–'}</td>
                  {['emails', 'sms', 'ai'].map((k) => (
                    <td key={k} className="nowrap small">
                      {(r.usage?.[k] ?? 0).toLocaleString('en-GB')}
                      <span className="muted">{lim(k)}</span>
                    </td>
                  ))}
                  <td className="nowrap">{r.mrr_cents ? money(r.mrr_cents) : '–'}</td>
                  <td>
                    <button className="btn small secondary" disabled={!plans.data!.length} onClick={() => setEdit(r)}>
                      Plan
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {signups.data && signups.data.length > 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <h3 style={{ marginTop: 0 }}>Signups through the signup page</h3>
          <table className="t">
            <tbody>
              {signups.data.slice(0, 20).map((s) => (
                <tr key={s.id}>
                  <td className="nowrap muted small">{d(s.created_at)}</td>
                  <td>
                    {s.company}
                    <div className="muted small">{s.email}</div>
                  </td>
                  <td>{s.plan_name}</td>
                  <td>
                    <Badge tone={s.status === 'done' ? 'green' : s.status === 'failed' ? 'red' : 'gray'}>{s.status === 'done' ? 'Created' : s.status === 'failed' ? "Error" : "awaiting payment"}</Badge>
                    {s.error && <div className="muted small">{s.error}</div>}
                  </td>
                  <td>
                    {s.status === 'done' && (
                      <button
                        className="btn small ghost"
                        onClick={async () => {
                          const r = await act(() => api.post(`/api/saas/signups/${s.id}/invite`), 'Invitation created');
                          if (r?.url) window.prompt('Invitation link (valid for 7 days):', r.url);
                        }}
                      >
                        Resend invitation
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && (
        <AccountEditor
          row={edit}
          plans={plans.data}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            void rows.reload();
          }}
        />
      )}
    </>
  );
}

// --- settings ---------------------------------------------------------------------------

const HOOK_EVENTS = ['checkout.session.completed', 'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted', 'invoice.paid', 'invoice.payment_failed'];

function Settings({ data, onChange }: { data: any; onChange: (s: any) => void }) {
  const snaps = useLoad(() => api.get<any[]>('/api/snapshots'), []);
  const locs = useLoad(() => api.get<any[]>('/api/saas/locations'), []);
  const [keys, setKeys] = useState({ secret_key: '', webhook_secret: '' });
  const [f, setF] = useState<any>(() => ({ ...data, unit_cost: { ...data.unit_cost } }));
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<any>(null);
  const save = async (body: any, ok = "Saved") => {
    setBusy(true);
    const r = await act(() => api.put('/api/saas/settings', body), ok);
    setBusy(false);
    if (r) {
      onChange(r);
      setF({ ...r, unit_cost: { ...r.unit_cost } });
    }
    return r;
  };
  return (
    <>
      <div className="card" style={{ maxWidth: 820 }}>
        <h2 style={{ marginTop: 0 }}>
          <Icon name="card" /> Agency Stripe {data.connected ? <Badge tone="green">connected</Badge> : <Badge>Not connected</Badge>} {data.connected && <Badge tone={data.live ? 'blue' : 'yellow'}>{data.live ? 'Live' : 'Test mode'}</Badge>}
        </h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Your agency Stripe account for customer subscriptions, separate from the Stripe account each sub-account uses for its own invoices.
        </p>
        {data.account && (
          <p>
            Konto: <strong>{data.account.name}</strong> <span className="muted small">{data.account.id} · {data.key_hint}</span>
          </p>
        )}
        <Field label="Secret key" hint="Stripe Dashboard → Developers → API keys (use sk_test_… for testing)">
          <Input type="password" value={keys.secret_key} onChange={(v) => setKeys({ ...keys, secret_key: v.trim() })} placeholder={data.key_set ? `Saved (${data.key_hint}) – leave blank to keep` : 'sk_live_… or sk_test_…'} autoComplete="off" />
        </Field>
        <h3>Webhook {data.webhook_set ? <Badge tone="green">Configured</Badge> : <Badge tone="yellow">Missing</Badge>}</h3>
        <MoreFields id="saas-webhook" label="Set up webhook" values={[data.key_set && !data.webhook_set]}>
        <ol className="steps small">
          <li>Stripe → Developers → Webhooks → “Add endpoint”</li>
          <li>
            URL: <CodeBox text={data.webhook_url} />
          </li>
          <li>
            Ereignisse:{' '}
            {HOOK_EVENTS.map((e, i) => (
              <span key={e}>
                {i ? ', ' : ''}
                <code>{e}</code>
              </span>
            ))}
          </li>
          <li>Enter the signing secret (whsec_…) here</li>
        </ol>
        <Field label="Webhook Signing Secret">
          <Input type="password" value={keys.webhook_secret} onChange={(v) => setKeys({ ...keys, webhook_secret: v.trim() })} placeholder={data.webhook_set ? 'Saved – leave blank to keep' : 'whsec_…'} autoComplete="off" />
        </Field>
        </MoreFields>
        <div className="actions">
          <button className="btn" disabled={busy || (!keys.secret_key && !keys.webhook_secret)} onClick={() => save(keys).then((r) => r && setKeys({ secret_key: '', webhook_secret: '' }))}>
            Save
          </button>
          <button className="btn secondary" disabled={busy || (!data.key_set && !keys.secret_key)} onClick={async () => setCheck(await act(() => api.post('/api/saas/settings/test', keys.secret_key ? { secret_key: keys.secret_key } : {})))}>
            Test connection
          </button>
          {data.connected && (
            <button className="btn ghost" onClick={() => confirmAsk('Disconnect agency Stripe? New subscriptions and payment links will no longer work.') && act(() => api.del('/api/saas/settings/stripe'), "Disconnected").then((r) => r && onChange(r))}>
              Disconnect
            </button>
          )}
        </div>
        {check && (
          <p className="small">
            <Badge tone="green">✓ Connection successful</Badge> {check.account.name} ({check.live ? 'Live' : 'Test mode'})
          </p>
        )}
      </div>

      <div className="card" style={{ maxWidth: 820 }}>
        <h2 style={{ marginTop: 0 }}>Anmeldeseite</h2>
        <Check checked={!!f.signup_enabled} onChange={(v) => setF({ ...f, signup_enabled: v })} label="Signup page is active – customers can choose a plan themselves" />
        <Field label="Address" hint="Also available on your white-label app domain">
          <div className="actions">
            <CodeBox text={data.signup_url} />
            <a className="btn small secondary" href="/signup" target="_blank" rel="noopener">
              Open
            </a>
          </div>
        </Field>
        <Field label="Heading">
          <Input value={f.signup_title} onChange={(v) => setF({ ...f, signup_title: v })} placeholder="Start with your name" />
        </Field>
        <Field label="Text below the heading">
          <Textarea value={f.signup_text} onChange={(v) => setF({ ...f, signup_text: v })} rows={2} />
        </Field>
        <MoreFields id="saas-signup" values={[f.terms_url, f.default_snapshot_id, f.mail_location_id, f.activate_workflows]}>
        <Field label="Link to your terms" hint="Customers must check the box">
          <Input value={f.terms_url} onChange={(v) => setF({ ...f, terms_url: v })} placeholder="https://…" />
        </Field>
        <div className="grid2">
          <Field label="Standard-Snapshot for new accounts" hint="Used when the plan has no snapshot">
            <Select value={f.default_snapshot_id} onChange={(v) => setF({ ...f, default_snapshot_id: v })} options={(snaps.data ?? []).map((s) => [s.id, s.name] as [string, string])} placeholder="None (empty account)" />
          </Field>
          <Field label="Send invitation emails from" hint="Uses that account’s email settings (SMTP)">
            <Select value={f.mail_location_id} onChange={(v) => setF({ ...f, mail_location_id: v })} options={(locs.data ?? []).map((l) => [l.location_id, l.name] as [string, string])} placeholder="The new sub-account" />
          </Field>
        </div>
        <Check checked={!!f.activate_workflows} onChange={(v) => setF({ ...f, activate_workflows: v })} label="Activate workflows from the snapshot immediately (otherwise save as drafts)" />
        </MoreFields>
      </div>

      <div className="card" style={{ maxWidth: 820 }}>
        <h2 style={{ marginTop: 0 }}>Overdue payments and rebilling</h2>
        <div className="grid2">
          <Field label="Grace period for overdue payment (days)" hint="The account becomes read-only afterward">
            <Input type="number" min={0} max={60} value={f.grace_days} onChange={(v) => setF({ ...f, grace_days: v })} />
          </Field>
        </div>
        <MoreFields id="saas-costs" label="Markup and your costs">
        <div className="grid2">
          <Field label="Standard-Aufschlag (%)" hint="Applied to your overage costs">
            <Input type="number" min={0} value={f.markup_percent} onChange={(v) => setF({ ...f, markup_percent: v })} />
          </Field>
        </div>
        <div className="grid3">
          {USAGE.map(([k, label]) => (
            <Field key={k} label={`Your cost per ${label === 'Emails' ? 'email' : label === 'AI calls' ? 'AI call' : 'SMS'} (cents)`}>
              <Input value={String(f.unit_cost?.[k] ?? '')} onChange={(v) => setF({ ...f, unit_cost: { ...f.unit_cost, [k]: v } })} inputMode="decimal" />
            </Field>
          ))}
        </div>
        <p className="muted small">Monthly overages are added to the customer’s next Stripe invoice after the month ends.</p>
        </MoreFields>
        <button
          className="btn"
          disabled={busy}
          onClick={() =>
            save({
              signup_enabled: f.signup_enabled,
              signup_title: f.signup_title,
              signup_text: f.signup_text,
              terms_url: f.terms_url,
              default_snapshot_id: f.default_snapshot_id,
              mail_location_id: f.mail_location_id,
              activate_workflows: f.activate_workflows,
              grace_days: Number(f.grace_days),
              markup_percent: Number(f.markup_percent),
              unit_cost: Object.fromEntries(USAGE.map(([k]) => [k, String(f.unit_cost?.[k] ?? 0).replace(',', '.')])),
            })
          }
        >
          Save settings
        </button>
      </div>
    </>
  );
}

export function SaasAdmin() {
  const [tab, setTab] = useState('overview');
  const settings = useLoad(() => api.get('/api/saas/settings'), []);
  if (!settings.data) return <Spinner />;
  return (
    <>
      <div className="saas-subtabs" data-tour="saas-tabs">
        <Tabs
          tabs={[
            ['overview', "Overview"],
            ['plans', 'Plans'],
            ['accounts', 'Customer subscriptions'],
            ['settings', "Settings"],
          ]}
          value={tab}
          onChange={setTab}
        />
        {settings.data.signup_enabled && <Copy text={settings.data.signup_url} label="Copy signup link" />}
      </div>
      {tab === 'overview' && <Overview goSettings={() => setTab('settings')} />}
      {tab === 'plans' && <Plans settings={settings.data} />}
      {tab === 'accounts' && <Accounts />}
      {tab === 'settings' && <Settings data={settings.data} onChange={settings.setData} />}
    </>
  );
}
