import { useEffect, useState } from 'react';
import { api, d } from '../api';
import { Icon } from '../icons';
import { Badge, Check, Empty, Field, Input, Modal, PageHead, Select, Spinner, Stat, Tabs, Textarea, act, confirmAsk, navigate, toast, useLoad } from '../ui';
import { dlHref, germanDate, qty, ymdLocal } from './boCommon';
import { HrAbsences, HrChecklists, HrEmployees, HrWorkingTime } from './HrAdmin';
import { SortableGrid } from '../sortable/Sortable';

/**
 * Human resources: employees, absences and approvals, team calendar, vacation balances, checklists, and working-time overview.
 * Everyone can access “My area” (their own record only). HR staff must be explicitly granted access to the “HR” area.
 * Salary and other sensitive fields require separate authorization; see docs/backoffice.md.
 */

export const ABS_TYPES: [string, string][] = [['vacation', 'Vacation'], ['sick', 'Sick leave'], ['other', "Other"]];
export const absLabel = (a: { type: string; label?: string }) => (a.type === 'other' && a.label ? a.label : ABS_TYPES.find(([k]) => k === a.type)?.[1] ?? a.type);
export const ABS_STATUS: Record<string, [string, 'gray' | 'green' | 'red' | 'blue' | 'yellow']> = { requested: ['Requested', 'yellow'], approved: ['Approved', 'green'], rejected: ['Rejected', 'red'], cancelled: ["Withdrawn", 'gray'] };
export const period = (a: { start_date: string; end_date: string }) => (a.start_date === a.end_date ? germanDate(a.start_date) : `${germanDate(a.start_date)} – ${germanDate(a.end_date)}`);
export const days = (n: number) => `${qty(n)} ${n === 1 ? 'day' : 'days'}`;

const HR_TABS: [string, string][] = [
  ['overview', "Overview"],
  ['employees', 'Employees'],
  ['absences', "Absences"],
  ['calendar', 'Team calendar'],
  ['time', 'Working time'],
  ['checklists', "Checklists"],
  ['holidays', 'Public holidays'],
  ['settings', "Settings"],
  ['me', 'My area'],
];

export function Hr({ tab }: { tab?: string }) {
  const me = useLoad(() => api.get('/api/me/hr'), []);
  const m = me.data;
  if (!m) return me.error ? <p style={{ color: 'var(--red)' }}>{me.error}</p> : <Spinner />;
  const tabs = m.is_hr ? HR_TABS : [['me', 'My area']];
  const t = tabs.some(([k]) => k === tab) ? tab! : m.is_hr ? 'overview' : 'me';
  return (
    <>
      <PageHead title="Human resources" sub={m.is_hr ? 'Employees, absences, vacation, and checklists.' : 'Your absences, vacation, and documents.'} />
      {m.is_hr && !m.can_sensitive && (
        <div className="bo-note compact" role="note">
          <Icon name="lock" size={16} />
          <span>Salary, bank details, tax ID, and other sensitive fields are restricted. Only administrators and people authorized in Settings can see them.</span>
        </div>
      )}
      {tabs.length > 1 && <Tabs tabs={tabs as [string, string][]} value={t} onChange={(v) => navigate(`personal/${v}`)} />}
      {t === 'overview' && <Overview />}
      {t === 'employees' && <HrEmployees canSensitive={m.can_sensitive} defaultState={m.default_state} states={m.states} />}
      {t === 'absences' && <HrAbsences />}
      {t === 'calendar' && <TeamCalendar />}
      {t === 'time' && <HrWorkingTime />}
      {t === 'checklists' && <HrChecklists />}
      {t === 'holidays' && <Vacations states={m.states} defaultState={m.default_state} />}
      {t === 'settings' && <HrSettings onChange={() => void me.reload()} />}
      {t === 'me' && <MyArea me={m} onChange={() => void me.reload()} />}
    </>
  );
}

// --- overview ---------------------------------------------------------------------------------------------------------------

function Overview() {
  const st = useLoad(() => api.get('/api/hr/status'), []);
  const req = useLoad(() => api.get('/api/hr/absences?status=requested'), []);
  const [decide, setDecide] = useState<{ a: any; decision: 'approved' | 'rejected' }>();
  const s = st.data;
  const away = s?.away_today ?? {};
  return (
    <>
      <SortableGrid id="hr-stats" className="stats" data-tour="hr-stats">
        <Stat label="Active employees" value={s?.employees ?? '–'} />
        <Stat label="Pending requests" value={<span className={s?.pending_requests ? 'bo-neg' : undefined}>{s?.pending_requests ?? '–'}</span>} />
        <Stat label="On vacation today" value={away.vacation ?? 0} />
        <Stat label="Absent today (sick or other)" value={(away.sick ?? 0) + (away.other ?? 0)} />
        <Stat label="Open checklists" value={s?.open_checklists ?? '–'} />
      </SortableGrid>
      <div className="card" data-tour="hr-requests">
        <h2>Requests to review</h2>
        {req.loading && !req.data ? (
          <Spinner />
        ) : (req.data ?? []).length ? (
          <div className="bo-scroll"><table className="t">
            <tbody>
              {(req.data as any[]).map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>{a.employee_name}</strong>
                    <div className="muted small">{a.reason}</div>
                  </td>
                  <td>{absLabel(a)}</td>
                  <td>{period(a)}</td>
                  <td className="num">{days(a.days)}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {a.can_decide ? (
                      <>
                        <button className="btn small" onClick={() => setDecide({ a, decision: 'approved' })}>Approve</button>{' '}
                        <button className="btn small secondary" onClick={() => setDecide({ a, decision: 'rejected' })}>Reject</button>
                      </>
                    ) : (
                      <span className="muted small">Your own request</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        ) : (
          <Empty>No pending requests.</Empty>
        )}
      </div>
      {decide && <DecideModal a={decide.a} decision={decide.decision} url={`/api/hr/absences/${decide.a.id}/${decide.decision === 'approved' ? 'approve' : 'reject'}`} onClose={() => setDecide(undefined)} onDone={() => (setDecide(undefined), void req.reload(), void st.reload())} />}
    </>
  );
}

export function DecideModal({ a, decision, url, onClose, onDone }: { a: any; decision: 'approved' | 'rejected'; url: string; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [force, setForce] = useState(false);
  return (
    <Modal
      title={decision === 'approved' ? 'Approve request' : 'Reject request'}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>Cancel</button>
          <button className={`btn${decision === 'rejected' ? ' danger' : ''}`} onClick={async () => (await act(() => api.post(url, { note, ...(force ? { force: true } : {}), ...(url.includes('/api/me/') ? { decision } : {}) }), decision === 'approved' ? 'Approved' : 'Rejected')) && onDone()}>
            {decision === 'approved' ? 'Approve' : 'Reject'}
          </button>
        </>
      }
    >
      <p>
        <strong>{a.employee_name}</strong> · {absLabel(a)} · {period(a)} ({days(a.days)})
      </p>
      {a.reason && <p className="muted">„{a.reason}“</p>}
      {a.balance && <p className="muted small">Vacation balance {a.balance.year}: {qty(a.balance.available)} days available of {qty(a.balance.entitlement + a.balance.carryover)}.</p>}
      <Field label={decision === 'approved' ? 'Note (optional)' : "Reason"}>
        <Textarea value={note} onChange={setNote} rows={2} />
      </Field>
      {decision === 'approved' && !url.includes('/api/me/') && <Check checked={force} onChange={setForce} label="Approve even if the vacation balance is insufficient" />}
    </Modal>
  );
}

// --- my area ---------------------------------------------------------------------------------------------------------------------

function MyArea({ me, onChange }: { me: any; onChange: () => void }) {
  const e = me.employee;
  const [year, setYear] = useState(new Date().getFullYear());
  const bal = useLoad(() => (e ? api.get(`/api/me/hr/balance?year=${year}`) : Promise.resolve(undefined)), [year, e?.id]);
  const abs = useLoad(() => api.get(`/api/me/hr/absences?year=${year}`), [year]);
  const docs = useLoad(() => api.get('/api/me/hr/documents'), []);
  const lists = useLoad(() => api.get('/api/me/hr/checklists'), []);
  const [modal, setModal] = useState(false);
  const refresh = () => (void bal.reload(), void abs.reload(), onChange());
  const b = bal.data?.balance ?? me.balance;
  if (!e && !me.is_manager)
    return (
      <Empty>
        Your login is not linked to an employee record yet. Contact HR to request vacation and view your documents here.
      </Empty>
    );
  return (
    <>
      {e && (
        <div className="row" style={{ marginBottom: 14 }}>
          <div className="card grow" data-tour="hr-me-card">
            <h2>{e.name}</h2>
            <p className="muted">
              {[e.position, e.department].filter(Boolean).join(' · ') || 'Employee'} · {e.number}
            </p>
            <table className="t">
              <tbody>
                <tr><td className="muted">Start date</td><td>{germanDate(e.start_date)}</td></tr>
                <tr><td className="muted">Wochenstunden</td><td>{qty(e.weekly_hours)} ({e.work_days.map((x: number) => ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][x - 1]).join(', ')})</td></tr>
                <tr><td className="muted">Manager</td><td>{e.manager || '–'}</td></tr>
                <tr><td className="muted">Public holidays in</td><td>{me.states[e.state] ?? e.state}</td></tr>
              </tbody>
            </table>
          </div>
          <div className="card grow" data-tour="hr-balance">
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0 }}>Vacation {year}</h2>
              <div style={{ display: 'flex', gap: 4 }}>
                <button className="btn small secondary" aria-label="Vorjahr" onClick={() => setYear(year - 1)}>‹</button>
                <button className="btn small secondary" aria-label="Folgejahr" onClick={() => setYear(year + 1)}>›</button>
              </div>
            </div>
            {b ? <BalanceBlock b={b} /> : <Spinner />}
            <button className="btn" style={{ marginTop: 10 }} data-tour="hr-request" onClick={() => setModal(true)}>
              Abwesenheit beantragen
            </button>
          </div>
        </div>
      )}
      {me.is_manager && <MyApprovals onChange={refresh} />}
      {e && (
        <div className="card" style={{ marginBottom: 14 }} data-tour="hr-my-absences">
          <h2>My absences {year}</h2>
          {(abs.data ?? []).length ? (
            <div className="bo-scroll"><table className="t">
              <tbody>
                {(abs.data as any[]).map((a) => (
                  <tr key={a.id}>
                    <td>{absLabel(a)}</td>
                    <td>{period(a)}</td>
                    <td className="num">{days(a.days)}</td>
                    <td>
                      <Badge tone={ABS_STATUS[a.status]?.[1]}>{ABS_STATUS[a.status]?.[0]}</Badge>
                      {a.decision_note && <div className="muted small">{a.decision_note}</div>}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {(a.status === 'requested' || (a.status === 'approved' && a.start_date > ymdLocal())) && (
                        <button className="btn small ghost" onClick={async () => confirmAsk('Withdraw this request?') && (await act(() => api.post(`/api/me/hr/absences/${a.id}/cancel`, {}), "Withdrawn")) && refresh()}>
                          Withdraw
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          ) : (
            <Empty>No absences in {year}.</Empty>
          )}
        </div>
      )}
      <TeamCalendar compact />
      {e && (!!(lists.data ?? []).length || !!(docs.data ?? []).length) && (
        <div className="row" style={{ marginTop: 14 }}>
          {!!(lists.data ?? []).length && (
            <div className="card grow" data-tour="hr-my-checklists">
              <h2>Meine Checklisten</h2>
              {(lists.data as any[]).map((c) => (
                <MyChecklist key={c.id} c={c} onChange={() => void lists.reload()} />
              ))}
            </div>
          )}
          {!!(docs.data ?? []).length && (
            <div className="card grow" data-tour="hr-my-docs">
              <h2>Meine Unterlagen</h2>
              <div className="bo-scroll"><table className="t">
                <tbody>
                  {(docs.data as any[]).map((x) => (
                    <tr key={x.id}>
                      <td>
                        <a href={dlHref(`/api/me/hr/documents/${x.id}`)} target="_blank" rel="noreferrer">
                          <Icon name="doc" /> {x.name}
                        </a>
                      </td>
                      <td className="muted small">{x.category}</td>
                      <td className="muted small">{d(x.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </div>
          )}
        </div>
      )}
      {modal && <AbsenceModal mode="self" onClose={() => setModal(false)} onDone={() => (setModal(false), refresh())} />}
    </>
  );
}

export function BalanceBlock({ b }: { b: any }) {
  const total = b.entitlement + b.carryover - b.carryover_forfeited + b.adjustment;
  const used = Math.min(100, total ? ((b.taken + b.pending) / total) * 100 : 0);
  return (
    <>
      <div className="hbar" style={{ margin: '10px 0' }} title={`${qty(b.taken)} approved, ${qty(b.pending)} requested of ${qty(total)}`}>
        <i style={{ width: `${used}%` }} />
        <span>{Math.round(used)} %</span>
      </div>
      <table className="t">
        <tbody>
          <tr><td>Entitlement {b.year}</td><td className="num">{qty(b.entitlement)}</td></tr>
          {b.carryover > 0 && (
            <tr>
              <td>Carryover from previous year {b.carryover_expires && <span className="muted small">(expires on {germanDate(b.carryover_expires)})</span>}</td>
              <td className="num">{qty(b.carryover)}{b.carryover_forfeited > 0 && <span className="bo-neg"> (davon {qty(b.carryover_forfeited)} verfallen)</span>}</td>
            </tr>
          )}
          {b.adjustment !== 0 && <tr><td>Correction</td><td className="num">{b.adjustment > 0 ? '+' : ''}{qty(b.adjustment)}</td></tr>}
          <tr><td>Approved</td><td className="num">− {qty(b.taken)}</td></tr>
          <tr><td>Requested, pending</td><td className="num">− {qty(b.pending)}</td></tr>
          <tr className="total">
            <td><strong>Remaining</strong></td>
            <td className="num"><strong className={b.available < 0 ? 'bo-neg' : undefined}>{qty(b.available)} Tage</strong></td>
          </tr>
        </tbody>
      </table>
      <p className="muted small">Sickheitstage: {qty(b.sick)} · sonstige Abwesenheit: {qty(b.other)}</p>
    </>
  );
}

function MyApprovals({ onChange }: { onChange: () => void }) {
  const list = useLoad(() => api.get('/api/me/hr/approvals'), []);
  const [decide, setDecide] = useState<{ a: any; decision: 'approved' | 'rejected' }>();
  const rows: any[] = list.data ?? [];
  return (
    <div className="card" style={{ marginBottom: 14 }} data-tour="hr-approvals">
      <h2>Your team’s requests</h2>
      {rows.length ? (
        <div className="bo-scroll"><table className="t">
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td>
                  <strong>{a.employee_name}</strong>
                  <div className="muted small">{a.reason}</div>
                </td>
                <td>{absLabel(a)}</td>
                <td>{period(a)}</td>
                <td className="num">{days(a.days)}</td>
                <td className="muted small">{a.balance ? `${qty(a.balance.available)} days available` : ''}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <button className="btn small" onClick={() => setDecide({ a, decision: 'approved' })}>Approve</button>{' '}
                  <button className="btn small secondary" onClick={() => setDecide({ a, decision: 'rejected' })}>Reject</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      ) : (
        <Empty>No pending requests.</Empty>
      )}
      {decide && <DecideModal a={decide.a} decision={decide.decision} url={`/api/me/hr/absences/${decide.a.id}/decide`} onClose={() => setDecide(undefined)} onDone={() => (setDecide(undefined), void list.reload(), onChange())} />}
    </div>
  );
}

function MyChecklist({ c, onChange }: { c: any; onChange: () => void }) {
  return (
    <div style={{ marginBottom: 10 }}>
      <strong>{c.name}</strong> {c.status === 'done' && <Badge tone="green">erledigt</Badge>}
      {c.items.map((i: any) => (
        <label key={i.id} className="check" style={{ opacity: i.assignee === 'employee' ? 1 : 0.65 }}>
          <input type="checkbox" checked={i.done} disabled={i.assignee !== 'employee'} onChange={async (ev) => (await act(() => api.post(`/api/me/hr/checklists/${c.id}/items/${i.id}`, { done: ev.target.checked }))) && onChange()} /> {i.title}
          {i.due && <span className="muted small"> · through {germanDate(i.due)}</span>}
        </label>
      ))}
    </div>
  );
}

// --- request / enter an absence ---------------------------------------------------------------------------------------------------

export function AbsenceModal({ mode, employees, employeeId, onClose, onDone }: { mode: 'self' | 'hr'; employees?: any[]; employeeId?: string; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ employee_id: employeeId ?? '', type: 'vacation', label: '', start_date: ymdLocal(), end_date: ymdLocal(), half_start: false, half_end: false, reason: '', certificate: false, approved: false, force: false });
  const set = (k: string) => (v: any) => setF((s) => ({ ...s, [k]: v }));
  const hr = mode === 'hr';
  return (
    <Modal
      title={hr ? 'Abwesenheit eintragen' : 'Abwesenheit beantragen'}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>Cancel</button>
          <button
            className="btn"
            onClick={async () => {
              const { employee_id, approved, force, ...rest } = f;
              const body = hr ? { ...rest, employee_id, approved, force } : rest;
              const r = await act(() => api.post(hr ? '/api/hr/absences' : '/api/me/hr/absences', body));
              if (r) (toast(r.status === 'approved' ? `Added: ${days(r.days)}` : `Requested: ${days(r.days)}`), onDone());
            }}
          >
            {hr ? "Log" : f.type === 'sick' ? 'Sick melden' : 'Beantragen'}
          </button>
        </>
      }
    >
      {hr && !employeeId && (
        <Field label="Employee">
          <Select value={f.employee_id} onChange={set('employee_id')} placeholder="Choose" options={(employees ?? []).map((e) => [e.id, e.name] as [string, string])} />
        </Field>
      )}
      <div className="grid2">
        <Field label="Art">
          <Select value={f.type} onChange={set('type')} options={ABS_TYPES} />
        </Field>
        {f.type === 'other' && (
          <Field label="Description">
            <Input value={f.label} onChange={set('label')} placeholder="z. B. Sonderurlaub, Arzttermin" />
          </Field>
        )}
      </div>
      <div className="grid2">
        <Field label="From">
          <Input type="date" value={f.start_date} onChange={(v) => setF((s) => ({ ...s, start_date: v, end_date: s.end_date < v ? v : s.end_date }))} />
        </Field>
        <Field label="To (inclusive)">
          <Input type="date" value={f.end_date} onChange={set('end_date')} />
        </Field>
      </div>
      <div className="row">
        <Check checked={f.half_start} onChange={set('half_start')} label="First day is a half day" />
        <Check checked={f.half_end} onChange={set('half_end')} label="Last day is a half day" />
      </div>
      <p className="muted small">Only your workdays are counted. Weekends and public holidays in your state are excluded.</p>
      {f.type === 'sick' ? (
        <>
          <Check checked={f.certificate} onChange={set('certificate')} label="Medical certificate provided" />
          <p className="muted small">Only your absence is recorded, never the reason. Sick leave does not require approval.</p>
        </>
      ) : (
        <Field label="Note (optional)">
          <Textarea value={f.reason} onChange={set('reason')} rows={2} />
        </Field>
      )}
      {hr && (
        <div className="row">
          <Check checked={f.approved} onChange={set('approved')} label="Mark as approved immediately" />
          <Check checked={f.force} onChange={set('force')} label="Allow beyond the vacation entitlement" />
        </div>
      )}
    </Modal>
  );
}

// --- team calendar ----------------------------------------------------------------------------------------------------------------

export function TeamCalendar({ compact }: { compact?: boolean }) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const last = new Date(ym.y, ym.m + 1, 0).getDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  const from = `${ym.y}-${pad(ym.m + 1)}-01`;
  const to = `${ym.y}-${pad(ym.m + 1)}-${pad(last)}`;
  const cal = useLoad(() => api.get(`/api/me/hr/calendar?from=${from}&to=${to}`), [from, to]);
  const x = cal.data;
  const people = x ? [...new Map<string, string>(x.items.map((i: any) => [i.employee_id, i.name])).entries()].sort((a, b) => a[1].localeCompare(b[1])) : [];
  const hol = new Map<string, string>((x?.holidays ?? []).map((h: any) => [h.date, h.name]));
  const cell = (empId: string, day: number) => {
    const date = `${ym.y}-${pad(ym.m + 1)}-${pad(day)}`;
    return x?.items.find((i: any) => i.employee_id === empId && i.start_date <= date && i.end_date >= date);
  };
  const dow = (day: number) => new Date(ym.y, ym.m, day).getDay();
  const title = new Date(ym.y, ym.m, 1).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  return (
    <div className="card" data-tour="hr-calendar">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>{compact ? 'Teamkalender' : title}{compact && <span className="muted"> · {title}</span>}</h2>
        <div style={{ display: 'flex', gap: 4 }}>
          <button className="btn small secondary" aria-label="Previous month" onClick={() => setYm(ym.m === 0 ? { y: ym.y - 1, m: 11 } : { ...ym, m: ym.m - 1 })}>‹</button>
          <button className="btn small secondary" onClick={() => setYm({ y: now.getFullYear(), m: now.getMonth() })}>Today</button>
          <button className="btn small secondary" aria-label="Next month" onClick={() => setYm(ym.m === 11 ? { y: ym.y + 1, m: 0 } : { ...ym, m: ym.m + 1 })}>›</button>
        </div>
      </div>
      {!x ? (
        <Spinner />
      ) : !people.length ? (
        <Empty>No absences this month{x.holidays.length ? ` (public holidays: ${x.holidays.map((h: any) => `${germanDate(h.date).slice(0, 5)} ${h.name}`).join(', ')})` : ''}.</Empty>
      ) : (
        <div className="bo-cal-wrap">
          <table className="bo-cal">
            <thead>
              <tr>
                <th />
                {Array.from({ length: last }, (_, i) => i + 1).map((day) => (
                  <th key={day} className={`${[0, 6].includes(dow(day)) ? 'we' : ''}${hol.has(`${ym.y}-${pad(ym.m + 1)}-${pad(day)}`) ? ' hol' : ''}`} title={hol.get(`${ym.y}-${pad(ym.m + 1)}-${pad(day)}`)}>
                    {day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {people.map(([id, name]) => (
                <tr key={id}>
                  <th className="who">{name}</th>
                  {Array.from({ length: last }, (_, i) => i + 1).map((day) => {
                    const a = cell(id, day);
                    const date = `${ym.y}-${pad(ym.m + 1)}-${pad(day)}`;
                    return (
                      <td key={day} className={`${[0, 6].includes(dow(day)) ? 'we' : ''}${hol.has(date) ? ' hol' : ''}${a ? ` abs ${a.type}${a.status === 'requested' ? ' req' : ''}` : ''}`} title={a ? `${name}: ${a.label || { vacation: "Vacation", sick: 'Sick', other: "Other", away: 'Absent' }[a.type as string]}${a.status === 'requested' ? ' (requested)' : ''}` : undefined} />
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small">
        <span className="bo-key vacation" /> Vacation <span className="bo-key sick" /> sick <span className="bo-key other" /> other <span className="bo-key away" /> away <span className="bo-key hol" /> Public holiday · shaded = requested
        {!x?.holidays ? '' : ` · public holidays by ${x.state}`}
      </p>
    </div>
  );
}

// --- holidays ---------------------------------------------------------------------------------------------------------------------

function Vacations({ states, defaultState }: { states: Record<string, string>; defaultState: string }) {
  const [year, setYear] = useState(new Date().getFullYear());
  const [state, setState] = useState(defaultState);
  const r = useLoad(() => api.get(`/api/hr/holidays?year=${year}&state=${state}`), [year, state]);
  return (
    <div data-tour="hr-holidays">
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <div style={{ width: 240 }}>
          <Field label="State">
            <Select value={state} onChange={setState} options={Object.entries(states)} />
          </Field>
        </div>
        <div style={{ width: 110 }}>
          <Field label="Year">
            <Input type="number" value={year} onChange={(v) => setYear(Number(v) || year)} />
          </Field>
        </div>
      </div>
      {r.data ? (
        <div className="table-wrap" style={{ maxWidth: 520 }}>
          <table className="t">
            <tbody>
              {r.data.holidays.map((h: any) => (
                <tr key={h.date}>
                  <td>{germanDate(h.date)}</td>
                  <td className="muted">{new Date(`${h.date}T12:00:00`).toLocaleDateString('de-DE', { weekday: 'long' })}</td>
                  <td>{h.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Spinner />
      )}
      <p className="muted small">Public holidays for the entire state. Local holidays observed by individual municipalities (for example, Assumption Day in Bavaria and the Augsburg Peace Festival) are not included.</p>
    </div>
  );
}

// --- settings -----------------------------------------------------------------------------------------------------------------------

function HrSettings({ onChange }: { onChange: () => void }) {
  const s = useLoad(() => api.get('/api/hr/settings'), []);
  const users = useLoad(() => api.get('/api/hr/users'), []);
  const [f, setF] = useState<any>();
  useEffect(() => {
    const x = s.data;
    if (x && !f) setF({ default_state: x.default_state, default_vacation_days: String(x.default_vacation_days), carryover_expiry: x.carryover_expiry, carryover_max_days: x.carryover_max_days === null ? '' : String(x.carryover_max_days), sick_auto_approve: x.sick_auto_approve, sensitive_user_ids: x.sensitive_user_ids });
  }, [s.data]);
  if (!f || !s.data) return s.error ? <p style={{ color: 'var(--red)' }}>{s.error}</p> : <Spinner />;
  const set = (k: string) => (v: any) => setF((x: any) => ({ ...x, [k]: v }));
  const canEdit = s.data.can_edit_sensitive_users;
  const save = async () => {
    const body: any = { default_state: f.default_state, default_vacation_days: Number(f.default_vacation_days.replace(',', '.')), carryover_expiry: f.carryover_expiry, carryover_max_days: f.carryover_max_days === '' ? null : Number(f.carryover_max_days.replace(',', '.')), sick_auto_approve: f.sick_auto_approve };
    if (canEdit) body.sensitive_user_ids = f.sensitive_user_ids;
    if (await act(() => api.put('/api/hr/settings', body), "Saved")) (void s.reload(), onChange());
  };
  return (
    <>
      <div className="card" data-tour="hr-settings">
        <h2>Vacation and public holidays</h2>
        <div className="grid3">
          <Field label="State for public holidays" hint="Can be customized for each employee">
            <Select value={f.default_state} onChange={set('default_state')} options={Object.entries(s.data.states)} />
          </Field>
          <Field label="Annual vacation days (default)">
            <Input value={f.default_vacation_days} onChange={set('default_vacation_days')} inputMode="decimal" />
          </Field>
          <Field label="Carryover expires on (MM-DD)" hint="Leave blank for no expiration. Common setting: 03-31">
            <Input value={f.carryover_expiry} onChange={set('carryover_expiry')} placeholder="03-31" />
          </Field>
          <Field label="Maximum carryover days" hint="Empty = unlimited">
            <Input value={f.carryover_max_days} onChange={set('carryover_max_days')} inputMode="decimal" />
          </Field>
        </div>
        <Check checked={f.sick_auto_approve} onChange={set('sick_auto_approve')} label="Sick leave does not require approval" />
      </div>
      <div className="card" data-tour="hr-sensitive-access">
        <h2>Sensitive data access</h2>
        <p className="muted small">
          Only administrators and the people selected here can view salary, IBAN, tax ID, social security number, tax class, health insurance, date of birth, and confidential documents. Access is limited to the web interface (never API keys, MCP, or the app) and every access is logged. These people also need access to the “HR” area.
        </p>
        {canEdit ? (
          (users.data ?? []).filter((u: any) => u.role !== 'admin').length ? (
            (users.data as any[]).filter((u) => u.role !== 'admin').map((u) => (
              <Check key={u.id} checked={f.sensitive_user_ids.includes(u.id)} onChange={(v) => set('sensitive_user_ids')(v ? [...f.sensitive_user_ids, u.id] : f.sensitive_user_ids.filter((x: string) => x !== u.id))} label={`${u.name} (${u.email})`} />
            ))
          ) : (
            <p className="muted">There are no other logins in this sub-account.</p>
          )
        ) : (
          <p className="muted">Only administrators and previously authorized people can change this list.</p>
        )}
      </div>
      <button className="btn" onClick={save}>Save</button>
    </>
  );
}
