import { useMemo, useState } from 'react';
import { api, dt } from '../api';
import { Badge, Empty, pressable, Select, Spinner, Stat, useLoad } from '../ui';
import { Link } from '../ui';
import { euros, fmtDuration, fmtSession, percent } from './WebinarKit';
import type { TabProps } from './WebinarTabs';
import { SortableGrid } from '../sortable/Sortable';

/** Analytics tab: numbers per webinar and session, the drop-off curve, polls, registrations, and questions. */

/** The curve of how many attendees were in the room at each point of the video, as plain SVG (theme colours, no library). */
export function DropoffChart({ points, duration }: { points: { at_s: number; viewers: number; share: number }[]; duration: number }) {
  const W = 640;
  const H = 190;
  const pad = { l: 40, r: 12, t: 12, b: 28 };
  const x = (s: number) => pad.l + (duration ? (s / duration) * (W - pad.l - pad.r) : 0);
  const y = (share: number) => pad.t + (1 - share) * (H - pad.t - pad.b);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.at_s).toFixed(1)} ${y(p.share).toFixed(1)}`).join(' ');
  const area = points.length ? `${line} L${x(points[points.length - 1].at_s).toFixed(1)} ${y(0)} L${x(points[0].at_s).toFixed(1)} ${y(0)} Z` : '';
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="wb-chart" role="img" aria-label="Viewers in the room over the length of the video">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="grid" />
          <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="tick">
            {Math.round(t * 100)} %
          </text>
        </g>
      ))}
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <text key={t} x={x(duration * t)} y={H - 8} textAnchor={t === 0 ? 'start' : t === 1 ? 'end' : 'middle'} className="tick">
          {fmtDuration(duration * t)}
        </text>
      ))}
      <path d={area} className="area" />
      <path d={line} className="line" />
      {points.map((p) => (
        <circle key={p.at_s} cx={x(p.at_s)} cy={y(p.share)} r={3} className="dot">
          <title>{`${fmtDuration(p.at_s)}: ${p.viewers} Personen (${Math.round(p.share * 100)} %)`}</title>
        </circle>
      ))}
    </svg>
  );
}

export function StatsTab({ form, w }: TabProps) {
  const stats = useLoad(() => api.get(`/api/webinars/${w.id}/stats`), [w.id]);
  const [session, setSession] = useState('');
  const [filter, setFilter] = useState('');
  const regs = useLoad(() => api.get(`/api/webinars/${w.id}/registrations?limit=200${session ? `&session=${encodeURIComponent(session)}` : ''}${filter === 'yes' ? '&attended=1' : filter === 'no' ? '&attended=0' : ''}`), [w.id, session, filter]);
  const questions = useLoad(() => api.get<any[]>(`/api/webinars/${w.id}/questions`), [w.id]);
  const tz = w.tz || 'America/Los_Angeles';
  const s = stats.data;
  const totals = s?.totals;
  const sessionOptions = useMemo(() => (s?.sessions ?? []).map((x: any) => [x.start, x.start === 'ondemand' ? 'Started immediately (all)' : fmtSession(x.start, tz)] as [string, string]), [s, tz]);
  if (stats.loading && !s) return <Spinner />;
  if (!s) return <Empty>Could not load analytics.</Empty>;
  return (
    <div data-tour="webinar-stats">
      <SortableGrid id="webinar.stats" className="stats">
        <Stat label="Registrations" value={totals.registrations} sub={totals.cancelled ? `${totals.cancelled} canceled` : undefined} />
        <Stat label="Attended" value={totals.attended} sub={`Show-up rate ${percent(totals.show_up_rate)}`} />
        <Stat label="Average watch time" value={fmtDuration(totals.avg_watch_s)} sub={`${totals.avg_watch_pct}% of the video`} />
        <Stat label="Offer clicks" value={totals.cta_clicks} sub={`${totals.cta_unique} people`} />
        <Stat label="Purchases" value={totals.purchases} sub={`Conversion rate ${percent(totals.conversion_rate)}`} />
        <Stat label="Revenue" value={euros(totals.revenue_cents)} />
        <Stat label="Replay views" value={totals.replay_views} sub="Views" />
        <Stat label="Questions" value={totals.questions} />
      </SortableGrid>

      <div className="card" style={{ marginBottom: 14 }}>
        <h3>How long do viewers stay?</h3>
        <p className="muted small">Share of attendees who were still in the room at each point in the video. Late arrivals are counted from the time they joined.</p>
        {totals.attended ? <DropoffChart points={s.dropoff} duration={form.duration_s || w.duration_s} /> : <p className="muted">No one has joined yet.</p>}
      </div>

      <h3>Appointments</h3>
      {s.sessions.length ? (
        <div className="table-wrap" style={{ marginBottom: 14 }}>
          <table className="t">
            <thead>
              <tr>
                <th>Session</th>
                <th className="num">Registrations</th>
                <th className="num">Attended</th>
                <th className="num">Show-up</th>
                <th className="num">Avg. watch time</th>
                <th className="num">Clicks</th>
                <th className="num">Purchases</th>
                <th className="num">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {s.sessions.map((x: any) => (
                <tr key={x.start} className="click" {...pressable(() => setSession(x.start === session ? '' : x.start))}>
                  <td>
                    {x.start === 'ondemand' ? 'Started immediately' : fmtSession(x.start, tz)} {x.kind === 'jit' && <Badge tone="blue">Just in time</Badge>} {x.seats > 0 && x.registrations >= x.seats && <Badge tone="yellow">Full</Badge>}
                  </td>
                  <td className="num">
                    {x.registrations}
                    {x.seats > 0 ? ` / ${x.seats}` : ''}
                  </td>
                  <td className="num">{x.attended}</td>
                  <td className="num">{percent(x.show_up_rate)}</td>
                  <td className="num">{fmtDuration(x.avg_watch_s)}</td>
                  <td className="num">{x.cta_clicks}</td>
                  <td className="num">{x.purchases}</td>
                  <td className="num">{euros(x.revenue_cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No registrations yet.</Empty>
      )}

      {s.polls.length > 0 && (
        <div className="card" style={{ marginBottom: 14 }}>
          <h3>Surveys</h3>
          {s.polls.map((p: any) => (
            <div key={p.id} className="wb-pollres">
              <b>{p.question}</b> <span className="muted small">{p.total} responses</span>
              {p.options.map((o: any) => (
                <div key={o.label} className="wb-bar">
                  <span className="fill" style={{ width: `${p.total ? Math.round((o.count / p.total) * 100) : 0}%` }} />
                  <span className="lbl">
                    {o.label} – {o.count}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      <h3>Registrants</h3>
      <div className="actions" style={{ marginBottom: 10 }}>
        <Select value={session} onChange={setSession} placeholder="All sessions" options={sessionOptions} />
        <Select value={filter} onChange={setFilter} placeholder="All" options={[['yes', 'Attended only'], ['no', 'No-shows only']]} />
        <span className="muted small">{regs.data ? `${regs.data.total} entries` : ''}</span>
      </div>
      {regs.data?.registrations.length ? (
        <div className="table-wrap" style={{ marginBottom: 14 }}>
          <table className="t">
            <thead>
              <tr>
                <th>Contact</th>
                <th>Session</th>
                <th>Status</th>
                <th className="num">Seen</th>
                <th>Quote</th>
                <th>Replay</th>
              </tr>
            </thead>
            <tbody>
              {regs.data.registrations.map((r: any) => (
                <tr key={r.id}>
                  <td>
                    <Link to={`contacts/${r.contact_id}`}>{r.name}</Link>
                    <div className="muted small">{r.email}</div>
                  </td>
                  <td>{r.session_kind === 'ondemand' ? `Immediate, ${dt(r.session_start)}` : fmtSession(r.session_start, tz)}</td>
                  <td>{r.status === 'cancelled' ? <Badge tone="red">Canceled</Badge> : r.attended ? <Badge tone="green">Attended</Badge> : new Date(r.session_start) > new Date() ? <Badge>Registered</Badge> : <Badge tone="yellow">No-show</Badge>}</td>
                  <td className="num">{r.attended ? `${r.watch_pct}% (${fmtDuration(r.watched_s)})` : '–'}</td>
                  <td>{r.purchased ? <Badge tone="green">Purchased {euros(r.purchase_cents)}</Badge> : r.cta_clicked ? <Badge tone="blue">Clicked</Badge> : '–'}</td>
                  <td>{r.replay_watched ? '✓' : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">No entries.</p>
      )}

      <h3>Questions for the team</h3>
      {(questions.data ?? []).length ? (
        <div className="card">
          {(questions.data ?? []).map((q: any) => (
            <div key={q.id} className="wb-q">
              <div>
                <b>{q.name}</b> <span className="muted small">{dt(q.created_at)}{q.offset_s !== null ? ` · at ${fmtDuration(q.offset_s)}` : ''}</span>
              </div>
              <div>{q.body}</div>
              {q.conversation_id && <Link to={`conversations/${q.conversation_id}`}>Reply in conversations →</Link>}
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">No questions yet. Questions also appear in conversations.</p>
      )}
    </div>
  );
}
