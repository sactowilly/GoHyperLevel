import { useState } from 'react';
import { api } from '../api';
import { ColumnChart } from '../charts/BarChart';
import { LineChart } from '../charts/LineChart';
import { color, type Shaped } from '../charts/core';
import { Empty, Select, Spinner, useLoad } from '../ui';
import { Kpi, Sec, euro } from './CommunityParts';
import { SortableGrid } from '../sortable/Sortable';

/**
 * Community → Zahlen: members over time, MRR and churn, trial conversion, active members per day, posts and comments per day,
 * top contributors and engagement. The numbers come from /api/community/groups/:id/analytics (services/community-growth.ts).
 */

const dayLabel = (ymd: string) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;
const cats = (rows: { day: string }[]) => rows.map((r) => ({ k: r.day, l: dayLabel(r.day) }));
const shaped = (rows: { day: string }[], series: { key: string; label: string; values: number[] }[]): Shaped => ({
  categories: cats(rows),
  series: series.map((s, i) => ({ ...s, color: color(i) })),
  format: 'number',
  measures: [0],
  integer: true,
});
const pct = (v: number | null | undefined) => (v === null || v === undefined ? '–' : `${String(v)}%`);

export function StatsTab({ group }: { group: any }) {
  const [days, setDays] = useState('30');
  const r = useLoad(() => api.get<any>(`/api/community/groups/${group.id}/analytics?days=${days}`), [group.id, days]);
  const a = r.data;
  return (
    <div className="cma">
      <div className="row" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <p className="muted" style={{ margin: 0 }}>
          Date range: {a ? `${dayLabel(a.range.from)} – ${dayLabel(a.range.to)}` : '…'}
        </p>
        <div style={{ width: 200 }}>
          <Select value={days} onChange={setDays} options={[['7', "Last 7 days"], ['30', "Last 30 days"], ['90', "Last 90 days"], ['365', "Last year"]]} />
        </div>
      </div>
      {r.error ? (
        <Empty>{r.error}</Empty>
      ) : !a ? (
        <Spinner />
      ) : (
        <>
          <SortableGrid id="community-stats" className="cma-kpis" data-tour="community-stats">
            <Kpi label="Members" value={a.totals.members} note={`${a.totals.new_in_range} new · ${a.totals.left_in_range} left`} />
            <Kpi label="Active today" value={a.totals.dau_today} note={`avg. ${String(a.totals.dau_avg)} per day`} />
            <Kpi label="Engagement" value={pct(a.totals.engagement_rate)} note={`${a.totals.mau} of ${a.totals.members} active in the last 30 days`} />
            <Kpi label="MRR (net)" value={euro(a.revenue.mrr_cents, a.revenue.currency)} note={`${euro(a.revenue.arr_cents, a.revenue.currency)} per year`} />
            <Kpi label="Paying" value={a.revenue.paying} note={`${a.revenue.trialing} in trial${a.revenue.past_due ? ` · ${a.revenue.past_due} past due` : ''}`} />
            <Kpi label="Churn" value={pct(a.churn.paying_rate)} note={`Paying · all members ${pct(a.churn.members_rate)}`} tone={a.churn.paying_rate > 10 ? 'red' : undefined} />
            <Kpi label="Trial → paid" value={pct(a.trials.conversion_rate)} note={`${a.trials.started} started · ${a.trials.converted} converted · ${a.trials.lost} lost`} />
            <Kpi label="Posts per day" value={String(a.totals.posts_per_day)} note={`${a.totals.comments_per_day} comments per day`} />
          </SortableGrid>
          {a.requests.pending > 0 && (
            <div className="cma-note">
              <strong>{a.requests.pending} membership requests are waiting.</strong> Find them under “Membership → Requests”.
            </div>
          )}
          <SortableGrid id="community.stats" className="cma-grid">
            <Sec title="Members" lead="All members at the end of each day.">
              <LineChart area height={240} data={shaped(a.members, [{ key: 'total', label: "Members", values: a.members.map((x: any) => x.total) }])} />
            </Sec>
            <Sec title="Joined and left" lead="Daily joins and departures (cancellations, failed payments, or removals).">
              <ColumnChart stacked height={240} data={shaped(a.members, [{ key: 'joined', label: "New", values: a.members.map((x: any) => x.joined) }, { key: 'left', label: 'Left', values: a.members.map((x: any) => x.left) }])} />
            </Sec>
            <Sec title="Active members per day" lead="Members who opened the community that day.">
              <LineChart height={240} data={shaped(a.dau, [{ key: 'dau', label: "Active", values: a.dau.map((x: any) => x.n) }])} />
            </Sec>
            <Sec title="Posts and comments per day">
              <ColumnChart stacked height={240} data={shaped(a.activity, [{ key: 'posts', label: 'Posts', values: a.activity.map((x: any) => x.posts) }, { key: 'comments', label: "Comments", values: a.activity.map((x: any) => x.comments) }])} />
            </Sec>
            <Sec title="Revenue by tier" lead="Net monthly recurring revenue (annual subscriptions divided by 12; excludes trials and one-time payments).">
              {a.revenue.by_tier.length ? (
                <div className="table-wrap" style={{ border: 0 }}>
                  <table className="t cma-table">
                    <thead>
                      <tr>
                        <th>Tier</th>
                        <th>Members</th>
                        <th>MRR</th>
                      </tr>
                    </thead>
                    <tbody>
                      {a.revenue.by_tier.map((t: any) => (
                        <tr key={t.tier_id}>
                          <td>{t.name}</td>
                          <td>{t.members}</td>
                          <td>{euro(t.mrr_cents, a.revenue.currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="muted">No tiered memberships yet.</p>
              )}
              {a.revenue.trial_mrr_cents > 0 && <p className="muted small">An additional {euro(a.revenue.trial_mrr_cents, a.revenue.currency)} per month will be counted when current trials convert to paid subscriptions. One-time payments in this period: {euro(a.revenue.one_time_cents, a.revenue.currency)}.</p>}
            </Sec>
            <Sec title="Most active members" lead="Ranked by points during this period.">
              {a.top_contributors.length ? (
                <ul className="cma-list">
                  {a.top_contributors.map((c: any, i: number) => (
                    <li key={c.contact_id}>
                      <b style={{ width: 24, textAlign: 'right' }}>{i + 1}</b>
                      <div className="grow">
                        <div>
                          <strong>{c.name}</strong>
                        </div>
                        <div className="muted small">
                          {c.posts} posts · {c.comments} comments
                        </div>
                      </div>
                      <b>{c.points}</b>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No one has earned points during this period yet.</p>
              )}
            </Sec>
          </SortableGrid>
        </>
      )}
    </div>
  );
}
