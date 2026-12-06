import { useState } from 'react';
import { api, dt } from '../api';
import { Badge, Check, Empty, Field, Input, Select, Spinner, act, confirmAsk, useLoad } from '../ui';
import { AdsModal, PlatformBadge, fromCents, toCents } from './AdsKit';
import { MoreFields } from '../areas/fields';

/** Campaign rules run every 30 minutes and can pause campaigns or send notifications. */

const METRICS: [string, string, string][] = [
  ['cpl', 'Cost per lead', '€'],
  ['cpc', 'Cost per click', '€'],
  ['ctr', 'Click-through rate (CTR)', '%'],
  ['spend', 'Spend', '€'],
  ['leads', 'Leads', 'count'],
];

export function AdsRules() {
  const { data, loading, reload } = useLoad(() => api.get<{ rules: any[]; log: any[] }>('/api/ads/rules'), []);
  const [edit, setEdit] = useState<any | null>(null);
  const [test, setTest] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <Spinner />;
  const rules = data?.rules ?? [];
  const probe = async () => {
    setBusy(true);
    const r = await act(() => api.post('/api/ads/rules/run', { dry_run: true, fresh: true }));
    setBusy(false);
    if (r) setTest(r);
  };
  return (
    <>
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <h2 style={{ margin: 0 }}>Rules for active campaigns</h2>
            <p className="muted small" style={{ margin: '4px 0 0' }}>For example: “Pause when cost per lead is over €25.” Rules are checked every 30 minutes against fresh data. They can only pause campaigns or send notifications; they cannot activate campaigns or increase budgets.</p>
          </div>
          <div className="actions">
            <button className="btn secondary" disabled={busy || !rules.length} onClick={probe}>
              Test run
            </button>
            <button className="btn" data-tour="ads-rule-new" onClick={() => setEdit({})}>
              + Rule
            </button>
          </div>
        </div>
      </div>
      {test && (
        <div className="card">
          <strong>Test run:</strong> Checked {test.checked} campaigns; {test.hits.length ? `${test.hits.length} would trigger:` : 'none would trigger.'}
          <ul>
            {test.hits.map((h: any, i: number) => (
              <li key={i}>
                “{h.rule}” for <PlatformBadge platform={h.platform} /> {h.campaign} (value {h.value === null ? '–' : (h.value / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}) → {h.action === 'pause' ? 'pause' : 'notify'}
              </li>
            ))}
          </ul>
          <small className="muted">No changes were made.</small>
        </div>
      )}
      {rules.length === 0 ? (
        <Empty>No rules yet.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="t">
            <thead>
              <tr>
                <th>Rule</th>
                <th>Applies to</th>
                <th>Triggered</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.name}</strong> {!r.enabled && <Badge>off</Badge>}
                    <div className="muted small">{r.text}</div>
                  </td>
                  <td className="muted">{r.campaign_ref ? 'one campaign' : 'all active campaigns'} · {r.platform === 'all' ? 'Meta & Google' : r.platform === 'meta' ? 'Meta' : 'Google'}</td>
                  <td className="muted">{r.times_triggered ? `${r.times_triggered}× · last ${dt(r.last_triggered_at)}` : '–'}</td>
                  <td className="ads-actions">
                    <button className="btn small secondary" onClick={async () => (await act(() => api.patch(`/api/ads/rules/${r.id}`, { enabled: !r.enabled })), reload())}>
                      {r.enabled ? 'Turn off' : 'Turn on'}
                    </button>
                    <button className="btn small secondary" onClick={() => setEdit(r)}>
                      Change
                    </button>
                    <button className="btn small ghost" onClick={async () => confirmAsk(`Delete rule “${r.name}”?`) && (await act(() => api.del(`/api/ads/rules/${r.id}`), "Deleted"), reload())}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(data?.log ?? []).length > 0 && (
        <div className="card">
          <h2>History</h2>
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Rule</th>
                  <th>Campaign</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {data!.log.slice(0, 20).map((l) => (
                  <tr key={l.id}>
                    <td className="muted">{dt(l.created_at)}</td>
                    <td>{l.rule_name}</td>
                    <td>
                      <PlatformBadge platform={l.platform} /> {l.campaign_name || l.campaign_id}
                    </td>
                    <td>{l.result}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {edit && <RuleModal rule={edit} onClose={() => setEdit(null)} onDone={() => (setEdit(null), reload())} />}
    </>
  );
}

function RuleModal({ rule, onClose, onDone }: { rule: any; onClose: () => void; onDone: () => void }) {
  const money = (m: string) => ['cpl', 'cpc', 'spend'].includes(m);
  const [f, setF] = useState({
    name: rule.name ?? '',
    platform: rule.platform ?? 'all',
    metric: rule.metric ?? 'cpl',
    op: rule.op ?? '>',
    value: rule.id ? (money(rule.metric) ? fromCents(rule.value) : String(rule.value)) : '',
    window_days: String(rule.window_days ?? 3),
    min_spend: fromCents(rule.min_spend_cents),
    action: rule.action ?? 'pause',
    enabled: rule.enabled !== false,
  });
  const set = (k: keyof typeof f, v: any) => setF({ ...f, [k]: v });
  const unit = METRICS.find((m) => m[0] === f.metric)![2];
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const body = { name: f.name, platform: f.platform, metric: f.metric, op: f.op, value: money(f.metric) ? toCents(f.value) : Number(String(f.value).replace(',', '.')), window_days: Number(f.window_days), min_spend_cents: toCents(f.min_spend), action: f.action, enabled: f.enabled };
    const r = await act(() => (rule.id ? api.patch(`/api/ads/rules/${rule.id}`, body) : api.post('/api/ads/rules', body)), "Saved");
    setBusy(false);
    if (r) onDone();
  };
  return (
    <AdsModal
      title={rule.id ? 'Edit rule' : 'New rule'}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={busy || f.value === ''} onClick={save}>
            Save
          </button>
        </>
      }
    >
      <div className="grid3">
        <Field label="If">
          <Select value={f.metric} onChange={(v) => set('metric', v)} options={METRICS.map(([k, l]) => [k, l] as [string, string])} />
        </Field>
        <Field label="is">
          <Select value={f.op} onChange={(v) => set('op', v)} options={[['>', "greater than"], ['<', "less than"]]} />
        </Field>
        <Field label={`Value (${unit})`}>
          <Input inputMode="decimal" value={f.value} onChange={(v) => set('value', v)} />
        </Field>
      </div>
      <div className="grid2">
        <Field label="Then">
          <Select value={f.action} onChange={(v) => set('action', v)} options={[['pause', 'Pause campaign'], ['notify', 'Notify only (log and event)']]} />
        </Field>
        <Field label="For">
          <Select value={f.platform} onChange={(v) => set('platform', v)} options={[['all', 'All active campaigns (Meta & Google)'], ['meta', 'All active Meta campaigns'], ['google', 'All active Google campaigns']]} />
        </Field>
      </div>
      <Check checked={f.enabled} onChange={(v) => set('enabled', v)} label="Rule is enabled" />
      {/* Simple mode keeps the default name, time window, and minimum spend behind one toggle. */}
      <MoreFields id="ads-rule" values={[f.name, f.window_days !== '3' && f.window_days, f.min_spend && Number(String(f.min_spend).replace(',', '.')) > 0]}>
        <Field label="Name (optional)">
          <Input value={f.name} onChange={(v) => set('name', v)} placeholder="e.g. Pause when CPL exceeds €25" />
        </Field>
        <div className="grid2">
          <Field label="Time window (days)" hint="The last 1–30 days">
            <Input inputMode="numeric" value={f.window_days} onChange={(v) => set('window_days', v)} />
          </Field>
          <Field label="Minimum spend (€)" hint="Avoids decisions based on too little data">
            <Input inputMode="decimal" value={f.min_spend} onChange={(v) => set('min_spend', v)} placeholder="0" />
          </Field>
        </div>
      </MoreFields>
      {f.metric === 'cpl' && <p className="muted small">Leads are counted from the CRM attribution data when available, otherwise from the ad platform. If there are no leads, existing spend counts as cost, so “over €25” also applies when spend reaches €25 without a lead.</p>}
    </AdsModal>
  );
}
