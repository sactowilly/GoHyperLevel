import { useState } from 'react';
import { api, d, dt, money } from '../api';
import { Icon } from '../icons';
import { act, Badge, Empty, Field, Input, Modal, pressable, Select, Spinner, Stat, Tabs, Textarea, useLoad } from '../ui';
import { useSession } from '../session';
import { PHASE_TONE, REASONS } from './CloudKit';
import { CloudSettingsForm } from './CloudSettings';
import { Slot } from '../slots';
import { SortableGrid } from '../sortable/Sortable';

/**
 * Agentur → Cloud: the operator console of the hosted service. Numbers (MRR, churn, trial conversion), the customer list
 * with the actions the operator has (extend a trial, comp a plan, change a plan, open the account with the customer's
 * consent, delete), the settings of the service, the legal texts and signups that failed; abuse and the waitlist plug in as slots.
 */

const EVENTS: Record<string, string> = {
  provisioned: 'Account created',
  trial_started: 'Trial started',
  trial_converted: 'Trial → subscription',
  trial_expired: 'Trial expired',
  trial_extended: 'Trial extended',
  subscribed: 'Subscription started',
  checkout_started: 'Checkout opened',
  payment_failed: "Payment failed",
  payment_recovered: 'Payment recovered',
  reactivated: "Access restored",
  read_only: 'Read-only',
  canceled: "Subscription ended",
  cancel_scheduled: 'Cancellation scheduled',
  cancel_undone: 'Cancellation reversed',
  plan_changed: 'Plan changed',
  comped: 'Plan comped',
  comp_ended: 'Comp ended',
  deletion_scheduled: 'Deletion scheduled',
  deletion_undone: 'Deletion canceled',
  deleted: "Deleted",
  export: 'Data exported',
  support_consent: 'Support access consent',
  support_open: 'Support access used',
  member_invited: 'User invited',
  member_removed: 'User removed',
  client_created: 'Customer account created',
  client_deleted: 'Customer account deleted',
  branding_changed: 'White label changed',
  domain_changed: 'Domain changed',
  legal_accepted: 'Terms accepted',
  mail_failed: 'Email failed',
  provision_failed: 'Provisioning failed',
  signup_blocked: 'Sign-up blocked',
  b2b_confirmed: 'Business customer confirmed',
  abuse_reported: 'Abuse reported',
  abuse_sending_paused: "Sending paused",
  abuse_sending_resumed: 'Sending resumed',
  abuse_sites_offline: "Sites offline",
  abuse_sites_online: "Put sites back online",
  abuse_suspended: "Account blocked",
  abuse_unsuspended: 'Account unblocked',
};
const PLANS: [string, string][] = [
  ['solo', 'Cloud Solo'],
  ['team', 'Cloud Team & Company'],
  ['agency', 'Cloud Agentur'],
];
const PHASES: [string, string][] = [
  ['', "All statuses"],
  ['trial', 'Trial'],
  ['active', "Active"],
  ['comped', 'Comped'],
  ['past_due', 'Payment overdue'],
  ['read_only', 'Read-only'],
  ['canceled', 'Canceled'],
  ['deletion_scheduled', 'Deletion scheduled'],
];

const pct = (n: number | null | undefined) => (n === null || n === undefined ? '–' : `${String(n).replace('.', ',')} %`);

function Overview({ go }: { go: (t: string) => void }) {
  const o = useLoad(() => api.get('/api/cloud/console/overview'), []);
  const x = o.data;
  if (!x) return <Spinner />;
  const h = x.health;
  const checks: [boolean, string, string?][] = [
    [h.stripe_connected, 'Stripe is connected', 'Key is under Agency → SaaS → Settings'],
    [h.webhook_set, 'Webhook secret is configured', 'Without a webhook, paid sign-ups will not create accounts'],
    [h.signup_open, 'Sign-up is open', 'Settings → Sign-up'],
    [h.mail_ready, 'System emails are being sent (configure an SMTP or email service sender, not “save only”)', 'Settings → Domain & email'],
    [!h.legal_open, 'Legal documents are complete', `${h.legal_open} document(s) have unresolved placeholders`],
    [!!h.cloud_domain, 'Cloud domain for <name>.domain is configured', 'Optional – otherwise paths are used'],
    [!h.saas_signup_open, 'The SaaS sign-up page (/signup) is disabled', 'In Cloud mode, sign-ups use /start'],
    [!!h.sites_domain, 'Customer website domain is configured (PGHL_CLOUD_SITES_DOMAIN)', 'Otherwise, customer websites are available only on their own verified domain, never on the login domain'],
    [!!h.offsite_backup, 'Off-site backup is configured', 'PGHL_BACKUP_S3_* and PGHL_BACKUP_KEY – status under Agency → System'],
  ];
  return (
    <>
      <SortableGrid id="cloud-stats" className="stats" data-tour="cloud-stats">
        <Stat label="MRR" value={money(x.mrr_cents, x.currency)} sub={`ARR ${money(x.arr_cents, x.currency)}`} />
        <Stat label="Paying customers" value={x.paying} sub={`${x.total} accounts total, ${x.new_30d} new in 30 days`} />
        <Stat label="Trials" value={x.counts.trial} sub="not yet generating revenue" />
        <Stat label="Trial → subscription" value={pct(x.trial.conversion_percent)} sub={`${x.trial.converted_90d} converted, ${x.trial.expired_90d} expired (90 days)`} />
        <Stat label="Churn (30 days)" value={pct(x.churn.rate_percent)} sub={`${x.churn.lost_30d} ended`} />
        <Stat label="Payment overdue" value={x.counts.past_due + x.counts.read_only} sub={`${x.counts.read_only} read-only`} />
      </SortableGrid>
      <SortableGrid id="cloud.cards" className="grid2 saas-grid">
        <div className="card" data-tour="cloud-health">
          <h3 style={{ marginTop: 0 }}>Setup</h3>
          <ul className="cloud-checks">
            {checks.map(([ok, label, hint]) => (
              <li key={label} className={ok ? 'ok' : 'todo'}>
                <Icon name={ok ? 'ok' : 'pending'} size={18} />
                <div>
                  {label}
                  {!ok && hint && <div className="muted small">{hint}</div>}
                </div>
              </li>
            ))}
          </ul>
          <button className="btn secondary small" onClick={() => go('settings')}>
            Open settings
          </button>
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Customers by plan</h3>
          <div className="table-wrap">
<table className="t">
            <thead>
              <tr>
                <th>Plan</th>
                <th>Accounts</th>
                <th>MRR</th>
              </tr>
            </thead>
            <tbody>
              {x.plans.map((p: any) => (
                <tr key={p.key}>
                  <td>{p.name}</td>
                  <td>
                    {p.count}
                    {p.trialing ? <span className="muted small"> ({p.trialing} trial)</span> : null}
                  </td>
                  <td>{money(p.mrr_cents, x.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
</div>
          {x.failed_signups > 0 && (
            <p className="notice-warn" style={{ marginTop: 12 }}>
              {x.failed_signups} paid sign-up(s) could not be provisioned.{' '}
              <a href="#" onClick={(e) => (e.preventDefault(), go('signups'))}>
                View
              </a>
            </p>
          )}
        </div>
      </SortableGrid>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Recent events</h3>
        {x.events.length ? (
          <div className="table-wrap">
<table className="t">
            <tbody>
              {x.events.map((e: any) => (
                <tr key={e.id}>
                  <td className="nowrap muted">{dt(e.at)}</td>
                  <td>{e.tenant_name || <span className="muted">Deleted account</span>}</td>
                  <td>{EVENTS[e.type] ?? e.type}</td>
                  <td className="muted small">{e.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
</div>
        ) : (
          <Empty>Nothing has happened yet.</Empty>
        )}
      </div>
    </>
  );
}

function TenantModal({ id, onClose, onChange }: { id: string; onClose: () => void; onChange: () => void }) {
  const session = useSession();
  const t = useLoad(() => api.get(`/api/cloud/console/tenants/${id}`), [id]);
  const [days, setDays] = useState('7');
  const [plan, setPlan] = useState('team');
  const [months, setMonths] = useState('');
  const [confirm, setConfirm] = useState('');
  const [notes, setNotes] = useState<string | null>(null);
  const x = t.data;
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    if (await act(fn, ok)) {
      void t.reload();
      onChange();
    }
  };
  return (
    <Modal title={x ? x.name : "Customer"} wide onClose={onClose}>
      {!x ? (
        <Spinner />
      ) : (
        <>
          <div className="row">
            <div className="grow">
              <p>
                <Badge tone={PHASE_TONE[x.phase] ?? 'gray'}>{x.phase_label}</Badge> {x.plan.name} · {x.plan.interval === 'year' ? 'yearly' : 'monthly'} · {x.billing === 'stripe' ? 'Stripe' : 'no Stripe'}
              </p>
              <p className="muted small">
                {x.email} · created {d(x.created_at)}
                {x.trial_end && ` · trial through ${d(x.trial_end)}`}
                {x.current_period_end && ` · subscription through ${d(x.current_period_end)}`}
                {x.deletion && ` · deletion ${d(x.deletion.at)}`}
              </p>
              <p className="muted small">
                {x.users} users{x.entitlements.client_accounts ? `, ${x.clients} customer accounts` : ''} · Emails {x.meters.emails.used.toLocaleString('en-US')} · Support access {x.support.active ? `through ${d(x.support.until)}` : 'not granted'}
              </p>
              {x.cancel_reason && (
                <p className="muted small">
                  Cancellation reason: {REASONS.find(([k]) => k === x.cancel_reason)?.[1] ?? x.cancel_reason}
                  {x.cancel_comment ? ` – „${x.cancel_comment}“` : ''}
                </p>
              )}
            </div>
          </div>
          <div className="actions" style={{ margin: '8px 0 14px' }}>
            <button
              className="btn"
              disabled={!x.support.active}
              title={x.support.active ? 'Open account for support' : 'The customer has not granted support access'}
              onClick={async () => {
                const r = await act(() => api.post<{ location_id: string }>(`/api/cloud/console/tenants/${id}/open`, { reason: 'Support' }));
                if (r?.location_id) {
                  onClose();
                  session.switchLocation(r.location_id);
                }
              }}
            >
              <Icon name="eye" /> Open account
            </button>
          </div>
          <div className="grid2">
            <Field label="Extend trial (days)">
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <Input value={days} onChange={setDays} />
                <button className="btn secondary" onClick={() => run(() => api.post(`/api/cloud/console/tenants/${id}/extend-trial`, { days: Number(days) }), 'Trial extended')}>
                  Extend
                </button>
              </div>
            </Field>
            <Field label="Change plan">
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <Select value={plan} onChange={setPlan} options={PLANS} />
                <button className="btn secondary" onClick={() => run(() => api.post(`/api/cloud/console/tenants/${id}/plan`, { plan }), 'Plan changed')}>
                  Change
                </button>
              </div>
            </Field>
            <Field label="Comp plan (months, leave blank for unlimited)">
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <Input value={months} onChange={setMonths} placeholder="e.g. 3" />
                <button className="btn secondary" onClick={() => run(() => api.post(`/api/cloud/console/tenants/${id}/comp`, { plan, ...(months ? { months: Number(months) } : {}) }), 'Plan comped')}>
                  Comp plan
                </button>
              </div>
            </Field>
            <Field label="Note (only visible to you)">
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <Input value={notes ?? x.notes} onChange={setNotes} />
                <button className="btn secondary" disabled={notes === null} onClick={() => run(() => api.patch(`/api/cloud/console/tenants/${id}`, { notes }), "Saved")}>
                  Save
                </button>
              </div>
            </Field>
          </div>
          <h4>History</h4>
          <div className="cloud-events">
            <div className="table-wrap">
<table className="t">
              <tbody>
                {x.events.map((e: any) => (
                  <tr key={e.id}>
                    <td className="nowrap muted">{dt(e.at)}</td>
                    <td>{EVENTS[e.type] ?? e.type}</td>
                    <td className="muted small">{e.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
</div>
          </div>
          <details style={{ marginTop: 14 }}>
            <summary>Delete account…</summary>
            <p className="muted small">Permanently deletes all data and sign-ins immediately. The customer will be notified by email, and the Stripe subscription will be canceled.</p>
            <Field label={`Type “${x.name}” to confirm`}>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <Input value={confirm} onChange={setConfirm} />
                <button
                  className="btn danger"
                  disabled={confirm !== x.name}
                  onClick={async () => {
                    if (await act(() => api.post(`/api/cloud/console/tenants/${id}/delete`, { confirm }), "Deleted")) {
                      onChange();
                      onClose();
                    }
                  }}
                >
                  Delete
                </button>
              </div>
            </Field>
          </details>
        </>
      )}
    </Modal>
  );
}

function Customers() {
  const [q, setQ] = useState('');
  const [phase, setPhase] = useState('');
  const [plan, setPlan] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const list = useLoad(() => api.get(`/api/cloud/console/tenants?q=${encodeURIComponent(q)}&phase=${phase}&plan=${plan}&limit=200`), [q, phase, plan]);
  const x = list.data;
  return (
    <div className="card" data-tour="cloud-customers">
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <div className="grow">
          <Field label="Search">
            <Input value={q} onChange={setQ} placeholder="Company, email…" />
          </Field>
        </div>
        <div>
          <Field label="Status">
            <Select value={phase} onChange={setPhase} options={PHASES} />
          </Field>
        </div>
        <div>
          <Field label="Plan">
            <Select value={plan} onChange={setPlan} options={[['', 'All plans'], ...PLANS]} />
          </Field>
        </div>
        <a className="btn secondary" style={{ marginBottom: 12 }} href="/api/cloud/console/tenants.csv" download>
          <Icon name="csv" /> CSV
        </a>
      </div>
      {!x ? (
        <Spinner />
      ) : x.items.length ? (
        <div className="table-wrap">
<table className="t">
          <thead>
            <tr>
              <th>Company</th>
              <th>Plan</th>
              <th>Status</th>
              <th>MRR</th>
              <th>Trial / subscription</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {x.items.map((r: any) => (
              <tr key={r.id} className="click" {...pressable(() => setOpen(r.id))}>
                <td>
                  {r.name}
                  <div className="muted small">{r.email}</div>
                </td>
                <td>
                  {r.plan_name}
                  <div className="muted small">{r.interval === 'year' ? 'yearly' : 'monthly'}</div>
                </td>
                <td>
                  <Badge tone={PHASE_TONE[r.phase] ?? 'gray'}>{r.phase_label}</Badge> {r.cancel_at_period_end && <Badge tone="yellow">Canceled</Badge>} {r.support && <Badge tone="purple">Support enabled</Badge>}
                </td>
                <td className="nowrap">{r.mrr_cents ? money(r.mrr_cents) : '–'}</td>
                <td className="nowrap">{d(r.status === 'trialing' ? r.trial_end : r.current_period_end)}</td>
                <td className="nowrap">{d(r.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
</div>
      ) : (
        <Empty>No customers found.</Empty>
      )}
      {open && <TenantModal id={open} onClose={() => setOpen(null)} onChange={() => void list.reload()} />}
    </div>
  );
}

function Legal() {
  const l = useLoad(() => api.get<{ docs: { doc: string; title: string; version: number; body: string; open_placeholders: string[]; accepted: number; created_at: string }[] }>('/api/cloud/console/legal'), []);
  const [edit, setEdit] = useState<Record<string, string>>({});
  if (!l.data) return <Spinner />;
  return (
    <div data-tour="cloud-legal">
      <div className="notice-warn">
        These texts are templates with placeholders and <strong>are not legal advice</strong>. Have them reviewed and enter your details under Settings → Provider. Each change creates a new version; customers will be asked to accept it. Placeholders: <code>{'{{operator.name}}'}</code>, <code>{'{{operator.address}}'}</code>, <code>{'{{customer.company}}'}</code>, <code>{'{{service}}'}</code>, <code>{'{{date}}'}</code>, <code>{'{{trial_days}}'}</code>…
      </div>
      {l.data.docs.map((x) => {
        const body = edit[x.doc] ?? x.body;
        return (
          <div className="card" key={x.doc}>
            <div className="saas-subtabs">
              <h3 style={{ marginTop: 0 }}>
                {x.title} <Badge>Version {x.version}</Badge> {x.open_placeholders.length > 0 && <Badge tone="yellow">{x.open_placeholders.length} unresolved placeholders</Badge>}
              </h3>
              <a href={`/cloud/legal/${x.doc}`} target="_blank" rel="noopener noreferrer">
                View page
              </a>
            </div>
            {x.open_placeholders.length > 0 && <p className="muted small">Open: {x.open_placeholders.map((p) => `{{${p}}}`).join(', ')}</p>}
            <Textarea value={body} onChange={(v) => setEdit({ ...edit, [x.doc]: v })} rows={12} className="mono" />
            <div className="actions" style={{ marginTop: 10 }}>
              <button
                className="btn"
                disabled={edit[x.doc] === undefined || edit[x.doc] === x.body}
                onClick={async () => {
                if (await act(() => api.put(`/api/cloud/console/legal/${x.doc}`, { body: edit[x.doc] }), 'New version published')) {
                    setEdit({ ...edit, [x.doc]: undefined as any });
                    void l.reload();
                  }
                }}
              >
                Publish as new version
              </button>
              <span className="muted small">{x.accepted} customers accepted this version</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Signups() {
  const s = useLoad(() => api.get<any[]>('/api/cloud/console/signups'), []);
  if (!s.data) return <Spinner />;
  return (
    <div className="card">
      <p className="muted small" style={{ marginTop: 0 }}>The system deletes pending sign-ups after 7 days and failed sign-ups after 30 days (privacy).</p>
      {s.data.length ? (
        <div className="table-wrap">
<table className="t">
          <thead>
            <tr>
              <th>When</th>
              <th>Company</th>
              <th>Plan</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {s.data.map((r) => (
              <tr key={r.id}>
                <td className="nowrap">{dt(r.created_at)}</td>
                <td>
                  {r.company}
                  <div className="muted small">{r.email}</div>
                </td>
                <td>{r.plan_key}</td>
                <td>
                  <Badge tone={r.status === 'done' ? 'green' : r.status === 'failed' ? 'red' : 'gray'}>{r.status}</Badge>
                  {r.error && <div className="muted small">{r.error}</div>}
                </td>
                <td>
                  {r.status === 'failed' && (
                    <button className="btn small secondary" onClick={async () => (await act(() => api.post(`/api/cloud/console/signups/${r.id}/retry`, {}), 'Retry attempted')) && s.reload()}>
                      Retry provisioning
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
</div>
      ) : (
        <Empty>No sign-ups.</Empty>
      )}
    </div>
  );
}

export function CloudConsole() {
  // ?tab=waitlist (the admins' push notification about a new waitlist entry links there)
  const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).get('tab') || 'overview');
  return (
    <div className="cloud" data-tour="cloud-console">
      <div className="saas-subtabs">
        <Tabs
          tabs={[
            ['overview', "Overview"],
            ['customers', "Customers"],
            ['settings', "Settings"],
            ['legal', 'Legal'],
            ['signups', 'Sign-ups'],
            ['abuse', 'Abuse'],
            ['waitlist', 'Waitlist'],
          ]}
          value={tab}
          onChange={setTab}
        />
        <div className="actions">
          <a className="btn small secondary" href="/cloud" target="_blank" rel="noopener noreferrer">
            Pricing page
          </a>
          <a className="btn small secondary" href="/start" target="_blank" rel="noopener noreferrer">
            Sign-up page
          </a>
        </div>
      </div>
      {tab === 'overview' && <Overview go={setTab} />}
      {tab === 'customers' && <Customers />}
      {tab === 'settings' && <CloudSettingsForm />}
      {tab === 'legal' && <Legal />}
      {tab === 'signups' && <Signups />}
      {tab === 'abuse' && <Slot name="cloud.abuse" />}
      {tab === 'waitlist' && <Slot name="cloud.waitlist" />}
    </div>
  );
}

