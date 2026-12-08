import { useState } from 'react';
import { api, dt, money } from '../api';
import { Icon } from '../icons';
import { Badge, Empty, Field, Input, Link, PageHead, Spinner, Stat, Tabs, act, confirmAsk, navigate, useLoad } from '../ui';
import { RangePicker, ymd } from './Ads';
import { AdsAudiences, AdsLeads } from './AdsAudiences';
import { AdsConnections } from './AdsConnect';
import { AdsModal, PlatformBadge, StatusBadge, fromCents, toCents } from './AdsKit';
import { AdsRules } from './AdsRules';
import { AdsWizard } from './AdsWizard';
import { SortableGrid } from '../sortable/Sortable';

/**
 * Ads: create and manage Meta (Facebook/Instagram) and Google Ads campaigns. Everything is created paused;
 * switching on and budget changes are confirmed here, and what API keys, MCP clients or the agent ask for lands
 * under "Freigaben". Server side: server/modules/ads-*.ts, docs/ads-manager.md.
 */

const TABS: [string, string][] = [
  ['campaigns', "Campaigns"],
  ['audiences', 'Audiences'],
  ['leads', 'Lead forms'],
  ['rules', "Rules"],
  ['connections', 'Connections'],
];

export function AdsManager({ path }: { path: string[] }) {
  const [first, id] = path;
  if (first === 'new' || first === 'edit') return <AdsWizard draftId={first === 'edit' ? id : undefined} />;
  const tab = TABS.some(([k]) => k === first) ? first! : 'campaigns';
  return (
    <div className="ads">
      <PageHead title="Ads" sub="Create and manage Meta and Google Ads campaigns. Campaigns start paused and require your confirmation to activate.">
        {tab === 'campaigns' && (
          <button className="btn" data-tour="ads-new" onClick={() => navigate('ads/new')}>
            + New campaign
          </button>
        )}
      </PageHead>
      <Tabs tabs={TABS} value={tab} onChange={(v) => navigate(`ads/${v}`)} />
      {tab === 'campaigns' && <Campaigns />}
      {tab === 'audiences' && <AdsAudiences />}
      {tab === 'leads' && <AdsLeads />}
      {tab === 'rules' && <AdsRules />}
      {tab === 'connections' && <AdsConnections />}
    </div>
  );
}

const VIA: Record<string, string> = { mcp: 'MCP client', agent: 'AI agent', api_key: 'API key', agency_key: 'Agency key' };
const int = (v: number | null | undefined) => (v ?? 0).toLocaleString('en-US');
const pct = (v: number | null | undefined) => (v === null || v === undefined ? '–' : `${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}%`);

type Row = {
  key: string;
  id: string | null;
  remote_id: string | null;
  platform: 'meta' | 'google';
  name: string;
  status: string;
  managed: boolean;
  budget_cents: number | null;
  budget_type: 'daily' | 'lifetime' | null;
  currency: string;
  last_error: string | null;
  metrics: { spend_cents: number; clicks: number; ctr: number | null; crm_leads: number; platform_leads: number; cpl_cents: number | null; currency: string } | null;
};

function Campaigns() {
  const [range, setRange] = useState({ from: ymd(new Date(Date.now() - 29 * 864e5)), to: ymd(new Date()) });
  const [busy, setBusy] = useState(false);
  const qs = `from=${range.from}&to=${range.to}&model=last`;
  const { data, loading, reload } = useLoad(() => api.get(`/api/ads/campaigns?${qs}`), [qs]);
  const approvals = useLoad(() => api.get<any[]>('/api/ads/approvals').catch(() => []), []);
  const [dialog, setDialog] = useState<null | { kind: 'activate' | 'budget' | 'approve'; row?: Row; approval?: any }>(null);
  const anyConnected = data?.connected?.meta || data?.connected?.google;
  const ref = (r: Row) => r.id ?? `${r.platform}:${r.remote_id}`;
  const refresh = async () => {
    setBusy(true);
    await act(async () => {
      await api.get(`/api/ads/campaigns?${qs}&refresh=1`);
      await api.post('/api/ads/sync', {}).catch(() => null);
    }, 'Updated');
    setBusy(false);
    void reload();
    void approvals.reload();
  };
  const run = async (fn: () => Promise<any>, ok: string) => {
    const r = await act(fn, ok);
    void reload();
    void approvals.reload();
    return r;
  };
  const tot = data?.totals;

  return (
    <>
      {(approvals.data ?? []).length > 0 && (
        <div className="card ads-approvals" data-tour="ads-approvals">
          <h2>Approvals ({approvals.data!.length})</h2>
          <p className="muted small">API keys, MCP clients, and the AI agent cannot spend money directly. They submit requests here for your review.</p>
          {approvals.data!.map((a) => (
            <div key={a.id} className="ads-approval">
              <div>
                <strong>{a.summary}</strong>
                <div className="muted small">
                  Requested through {VIA[a.requested_via] ?? a.requested_via ?? 'API'}{a.requested_by_name && a.requested_by_name !== VIA[a.requested_via] ? ` (${a.requested_by_name})` : ''} · {dt(a.created_at)} · expires {dt(a.expires_at)}
                </div>
              </div>
              <div className="actions">
                <button className="btn small" onClick={() => setDialog({ kind: 'approve', approval: a })}>
                  Review and approve
                </button>
                <button className="btn small secondary" onClick={() => confirmAsk('Reject this request? No changes will be made.') && run(() => api.post(`/api/ads/approvals/${a.id}/reject`, {}), 'Rejected')}>
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <RangePicker from={range.from} to={range.to} onChange={(from, to) => setRange({ from, to })}>
        <button className="btn secondary attr-export" disabled={busy} onClick={refresh} title="Refresh campaign status, budgets, and metrics from Meta and Google">
          <Icon name="refresh" /> {busy ? 'Loading…' : 'Refresh'}
        </button>
      </RangePicker>

      {loading && !data ? (
        <Spinner />
      ) : (
        <>
          {data && !anyConnected && (
            <Empty action={<Link to="ads/connections" className="btn">Connect ad account</Link>} tour="ads-empty">
              Connect Meta Ads or Google Ads to create and manage campaigns here.
            </Empty>
          )}
          {data && Object.entries(data.errors ?? {}).map(([p, e]) => (
            <p key={p} style={{ color: 'var(--red)' }}>
              {p === 'meta' ? 'Meta' : 'Google'}: {String(e)}
            </p>
          ))}
          {tot && data.campaigns.length > 0 && (
            <SortableGrid id="ads-manager.stats" className="stats">
              <Stat label="Spend" value={money(tot.spend_cents)} sub={`${int(tot.impressions)} impressions · ${int(tot.clicks)} clicks`} />
              <Stat label="CRM leads" value={tot.crm_leads} sub={`reported by ad platform: ${int(tot.platform_leads)}`} />
              <Stat label="Cost per lead" value={tot.cpl_cents === null ? '–' : money(tot.cpl_cents)} sub="Spend ÷ CRM leads" />
              <Stat label="ROAS" value={tot.roas === null ? '–' : `${tot.roas.toLocaleString('en-US', { minimumFractionDigits: 2 })}×`} sub="Revenue ÷ spend" />
            </SortableGrid>
          )}
          {data && anyConnected && data.campaigns.length === 0 && (
            <Empty action={<button className="btn" onClick={() => navigate('ads/new')}>Create your first campaign</button>}>No campaigns yet. Create one to save it as a paused draft. It will not spend money until you activate it.</Empty>
          )}
          {data && data.campaigns.length > 0 && (
            <div className="table-wrap" data-tour="ads-table">
              <table className="t ads-table">
                <thead>
                  <tr>
                    <th>Campaign</th>
                    <th>Status</th>
                    <th className="num">Budget</th>
                    <th className="num">Spend</th>
                    <th className="num">Clicks</th>
                    <th className="num">CTR</th>
                    <th className="num">Leads (CRM)</th>
                    <th className="num">CPL</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {(data.campaigns as Row[]).map((r) => {
                    const draft = r.status === 'draft' || r.status === 'error' || r.status === 'publishing';
                    const m = r.metrics;
                    return (
                      <tr key={r.key}>
                        <td>
                          <PlatformBadge platform={r.platform} /> <strong>{r.name}</strong>
                          {!r.managed && r.status !== 'ended' && <span className="muted small"> · from ad account</span>}
                          {r.last_error && <div className="small" style={{ color: 'var(--red)' }}>{r.last_error}</div>}
                        </td>
                        <td>
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="num">{r.budget_cents ? `${money(r.budget_cents, r.currency)}${r.budget_type === 'lifetime' ? ' total' : ' / day'}` : '–'}</td>
                        <td className="num">{m ? money(m.spend_cents, m.currency) : '–'}</td>
                        <td className="num">{m ? int(m.clicks) : '–'}</td>
                        <td className="num">{m ? pct(m.ctr) : '–'}</td>
                        <td className="num">{m ? m.crm_leads : '–'}</td>
                        <td className="num">{m?.cpl_cents == null ? '–' : money(m.cpl_cents, m.currency)}</td>
                        <td className="ads-actions">
                          {draft ? (
                            <>
                              <button className="btn small secondary" onClick={() => navigate(`ads/edit/${r.id}`)}>
                                {r.status === 'error' ? 'Fix' : 'Next'}
                              </button>
                              <button className="btn small ghost" onClick={() => confirmAsk(`Delete draft “${r.name}”?`) && run(() => api.del(`/api/ads/campaigns/${r.id}`), "Deleted")}>
                                Delete
                              </button>
                            </>
                          ) : r.status === 'ended' ? null : (
                            <>
                              {r.status === 'active' ? (
                                <button className="btn small secondary" onClick={() => run(() => api.post(`/api/ads/campaigns/${encodeURIComponent(ref(r))}/status`, { status: 'paused' }), "Paused")}>
                                  Pause
                                </button>
                              ) : (
                                <button className="btn small" onClick={() => setDialog({ kind: 'activate', row: r })}>
                                  Activate
                                </button>
                              )}
                              <button className="btn small secondary" onClick={() => setDialog({ kind: 'budget', row: r })}>
                                Budget
                              </button>
                              {r.managed && r.id && (
                                <button className="btn small ghost" title="Copy as a new draft" onClick={async () => { const c = await run(() => api.post(`/api/ads/campaigns/${r.id}/duplicate`, {}), 'Draft copy created'); if (c?.id) navigate(`ads/edit/${c.id}`); }}>
                                  Duplicate
                                </button>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {data?.campaigns?.length > 0 && !data.attribution && <p className="muted small">CRM leads are attributed through <code>utm_campaign</code> (Attribution module).</p>}
        </>
      )}

      {dialog?.kind === 'activate' && dialog.row && (
        <ActivateDialog
          row={dialog.row}
          onClose={() => setDialog(null)}
          onDone={async () => {
            const r = dialog.row!;
            setDialog(null);
            await run(() => api.post(`/api/ads/campaigns/${encodeURIComponent(r.id ?? `${r.platform}:${r.remote_id}`)}/status`, { status: 'active', confirm: true }), 'Activated');
          }}
        />
      )}
      {dialog?.kind === 'budget' && dialog.row && (
        <BudgetDialog
          row={dialog.row}
          onClose={() => setDialog(null)}
          onDone={async (cents) => {
            const r = dialog.row!;
            setDialog(null);
            await run(() => api.post(`/api/ads/campaigns/${encodeURIComponent(r.id ?? `${r.platform}:${r.remote_id}`)}/budget`, { amount_cents: cents, type: r.budget_type ?? undefined, confirm: true }), 'Budget updated');
          }}
        />
      )}
      {dialog?.kind === 'approve' && dialog.approval && (
        <AdsModal
          title="Review approval"
          onClose={() => setDialog(null)}
          footer={
            <>
              <button className="btn secondary" onClick={() => setDialog(null)}>
                Cancel
              </button>
              <button
                className="btn"
                data-tour="ads-approve"
                onClick={async () => {
                  const a = dialog.approval;
                  setDialog(null);
                  await run(() => api.post(`/api/ads/approvals/${a.id}/approve`, {}), 'Approved and executed');
                }}
              >
                Approve and execute
              </button>
            </>
          }
        >
          <p>
            <strong>{dialog.approval.summary}</strong>
          </p>
          <p className="muted">
            Requested through {VIA[dialog.approval.requested_via] ?? 'API'}{dialog.approval.requested_by_name && dialog.approval.requested_by_name !== VIA[dialog.approval.requested_via] ? ` (${dialog.approval.requested_by_name})` : ''}. Selecting “Approve” runs it immediately on {dialog.approval.platform === 'meta' ? 'Meta' : 'Google'} and records it in the log.
          </p>
        </AdsModal>
      )}
    </>
  );
}

function ActivateDialog({ row, onClose, onDone }: { row: Row; onClose: () => void; onDone: () => void }) {
  const budget = row.budget_cents ? `${money(row.budget_cents, row.currency)} ${row.budget_type === 'lifetime' ? 'total' : 'per day'}` : 'the configured budget';
  return (
    <AdsModal
      title="Activate campaign?"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" data-tour="ads-confirm" onClick={onDone}>
            Yes, activate now
          </button>
        </>
      }
    >
      <p>
        <strong>“{row.name}”</strong> on {row.platform === 'meta' ? 'Meta (Facebook & Instagram)' : 'Google Ads'} will be activated.
      </p>
      <p>
        <strong>This campaign will start spending money</strong> — up to {budget}. You can pause it at any time.
      </p>
    </AdsModal>
  );
}

function BudgetDialog({ row, onClose, onDone }: { row: Row; onClose: () => void; onDone: (cents: number) => void }) {
  const [v, setV] = useState(fromCents(row.budget_cents));
  const cents = toCents(v);
  const unit = row.budget_type === 'lifetime' ? 'total' : 'per day';
  return (
    <AdsModal
      title="Change budget"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={!cents || cents === row.budget_cents} onClick={() => onDone(cents)}>
            Change budget
          </button>
        </>
      }
    >
      <Field label={`New budget (${unit}, €)`} hint={row.budget_cents ? `Current: ${money(row.budget_cents, row.currency)} ${unit}` : 'Current budget is unknown. Select “Refresh” first.'}>
        <Input inputMode="decimal" value={v} onChange={setV} autoFocus />
      </Field>
      {cents > 0 && row.budget_cents && cents !== row.budget_cents && (
        <p className={cents > row.budget_cents ? '' : 'muted'}>
          {cents > row.budget_cents ? <Badge tone="yellow">Higher spend</Badge> : <Badge tone="green">Lower spend</Badge>} “{row.name}”: {money(row.budget_cents, row.currency)} → <strong>{money(cents, row.currency)}</strong> {unit}
        </p>
      )}
      <p className="muted small">The sub-account daily limit from Connections applies. The change takes effect on the ad platform immediately and is recorded in the log.</p>
    </AdsModal>
  );
}
