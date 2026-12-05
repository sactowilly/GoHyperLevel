import { useEffect, useState, type MutableRefObject } from 'react';
import './teamtools.css';
import { Icon } from '../icons';
import { api, dt } from '../api';
import { Badge, Check, Empty, Field, Input, Link, Modal, Select, Spinner, Textarea, act, confirmAsk, toast, useLoad } from '../ui';
import { ShareLink } from '../QrCode';
import { MoreFields } from '../areas/fields';

/**
 * The team calendar part of the calendar editor — type and team, booking-page questions, payment (Stripe), video link and
 * rules — and routing forms (“How can we help?” → calendar). One draft per calendar, one save.
 */

const KINDS: [string, string, string][] = [
  ['single', 'One-on-one', 'The usual appointment type — one person or the whole team.'],
  ['round_robin', "Round robin", 'Bookings rotate among available team members.'],
  ['collective', 'Collective', 'Everyone must be available — one appointment with the whole team.'],
  ['group', 'Group / class', 'Multiple attendees per appointment, with capacity and a waitlist.'],
];
const QTYPES: [string, string][] = [['text', 'Short answer'], ['textarea', 'Long answer'], ['choice', 'Single choice'], ['multi', 'Multiple choice'], ['checkbox', 'Checkbox']];
const DAYS: [string, string][] = [['mon', "Monday"], ['tue', "Tuesday"], ['wed', "Wednesday"], ['thu', "Thursday"], ['fri', "Friday"], ['sat', "Saturday"], ['sun', "Sunday"]];

export const TEAM_TABS: [string, string][] = [['team', "Type & team"], ['questions', 'Questions'], ['payment', "Payment"], ['video', "Video & rules"]];

const centsText = (c: number) => (c ? (c / 100).toFixed(2).replace('.', ',') : '');
const toCents = (t: string) => {
  const n = Number(t.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

function Money({ cents, onChange, label, hint }: { cents: number; onChange: (c: number) => void; label: string; hint?: string }) {
  const [text, setText] = useState(centsText(cents));
  return (
    <Field label={label} hint={hint}>
      <input inputMode="decimal" value={text} placeholder="0,00" onChange={(e) => (setText(e.target.value), onChange(toCents(e.target.value)))} onBlur={() => setText(centsText(toCents(text)))} />
    </Field>
  );
}

function Stepper({ value, onChange, min = 1, max = 10, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string }) {
  return (
    <div className="tc-step" role="group" aria-label={label}>
      <button type="button" className="tx-btn" aria-label="Decrease" disabled={value <= min} onClick={() => onChange(value - 1)}>
        −
      </button>
      <strong aria-live="polite">{value}</strong>
      <button type="button" className="tx-btn" aria-label="Increase" disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </button>
    </div>
  );
}

function HoursGrid({ value, onChange }: { value: Record<string, string[][]>; onChange: (v: Record<string, string[][]>) => void }) {
  return (
    <div className="tx-hours">
      {DAYS.map(([k, l]) => {
        const w = value[k]?.[0];
        return (
          <div key={k} className="tx-hours-row">
            <Check checked={!!w} onChange={(v) => onChange({ ...value, [k]: v ? [['09:00', '17:00']] : [] })} label={l} />
            <input type="time" aria-label={`${l} von`} disabled={!w} value={w?.[0] ?? '09:00'} onChange={(e) => onChange({ ...value, [k]: [[e.target.value, w?.[1] ?? '17:00']] })} />
            <span>–</span>
            <input type="time" aria-label={`${l} bis`} disabled={!w} value={w?.[1] ?? '17:00'} onChange={(e) => onChange({ ...value, [k]: [[w?.[0] ?? '09:00', e.target.value]] })} />
          </div>
        );
      })}
    </div>
  );
}

// --- the editor ---------------------------------------------------------------------------------------------------------

export function TeamEditor({ cal, tab, saveRef }: { cal: { id: string; name: string }; tab: string; saveRef: MutableRefObject<(() => Promise<boolean>) | null> }) {
  const detail = useLoad(() => api.get<any>(`/api/team-calendars/${cal.id}`), [cal.id]);
  const meta = useLoad(() => api.get<any>('/api/team-calendars/meta'), []);
  const [draft, setDraft] = useState<{ config: any; members: any[] } | null>(null);
  useEffect(() => {
    if (detail.data) setDraft({ config: structuredClone(detail.data.config), members: detail.data.members.map((m: any) => ({ user_id: m.user_id, name: m.name, weight: m.weight, hours: m.hours, connected: m.connected })) });
  }, [detail.data]);

  const needsMembers = draft ? draft.config.kind !== 'single' : false;
  saveRef.current = async () => {
    if (!draft) return false;
    const r = await act(() =>
      api.put<any>(`/api/team-calendars/${cal.id}`, {
        config: draft.config,
        ...(needsMembers || draft.members.length ? { members: draft.members.map((m) => ({ user_id: m.user_id, weight: m.weight, hours: m.hours ?? null })) } : {}),
      }),
    );
    if (!r) return false;
    toast('Team settings saved');
    for (const w of r.warnings ?? []) toast(w);
    void detail.reload();
    return true;
  };

  if (detail.error) return <Empty>{detail.error}</Empty>;
  if (!draft || !meta.data) return <Spinner />;
  const c = draft.config;
  const set = (patch: Record<string, unknown>) => setDraft({ ...draft, config: { ...c, ...patch } });
  const setPay = (patch: Record<string, unknown>) => set({ payment: { ...c.payment, ...patch } });
  const setMembers = (members: any[]) => setDraft({ ...draft, members });

  return (
    <div className="tx-set tc-editor" data-tour="team-calendar-editor">
      {tab === 'team' && (
        <>
          <div className="tc-kinds" role="radiogroup" aria-label="Calendar type" data-tour="team-kind">
            {KINDS.map(([k, label, text]) => (
              <button key={k} type="button" role="radio" aria-checked={c.kind === k} className={`tc-kind${c.kind === k ? ' on' : ''}`} onClick={() => set({ kind: k })}>
                <strong>{label}</strong>
                <span>{text}</span>
              </button>
            ))}
          </div>
          {needsMembers && (
            <Members
              members={draft.members}
              onChange={setMembers}
              people={meta.data.people}
              weighted={c.kind === 'round_robin' && c.distribution === 'weighted'}
              label={c.kind === 'group' ? 'Host' : c.kind === 'collective' ? 'Everyone' : 'Team'}
              calId={cal.id}
              onLinked={detail.reload}
            />
          )}
          {c.kind === 'round_robin' && (
            <div className="tc-opts">
              <Field label="When is a time available to book?" hint="Availability: any time when at least one person is free. Balanced: assign only while a person is not significantly ahead of the others.">
                <Select value={c.strategy} onChange={(v) => set({ strategy: v })} options={[['availability', 'Maximum availability'], ['equal', 'Balanced distribution']]} />
              </Field>
              <Field label="Distribution" hint="Weighted: members with a higher weight receive more appointments.">
                <Select value={c.distribution} onChange={(v) => set({ distribution: v })} options={[['even', 'Even'], ['weighted', "By weight"]]} />
              </Field>
            </div>
          )}
          {c.kind === 'group' && (
            <>
              <div className="tc-opts">
                <Field label="Seats per appointment">
                  <Input type="number" min={1} max={500} value={c.capacity} onChange={(v) => set({ capacity: Number(v) })} />
                </Field>
                <div className="tc-opts-check">
                  <Check checked={c.waitlist} onChange={(v) => set({ waitlist: v })} label="Waitlist when full" />
                </div>
              </div>
              <Waitlist calId={cal.id} />
            </>
          )}
          <h3 className="tx-h">Buffer</h3>
          <p className="muted small">Blank uses the calendar setting under “General.”</p>
          <div className="grid2">
            <Field label="Puffer davor (Min.)">
              <Input type="number" min={0} value={c.buffer_before ?? ''} placeholder="Use calendar setting" onChange={(v) => set({ buffer_before: v === '' ? null : Number(v) })} />
            </Field>
            <Field label="Puffer danach (Min.)">
              <Input type="number" min={0} value={c.buffer_after ?? ''} placeholder="Use calendar setting" onChange={(v) => set({ buffer_after: v === '' ? null : Number(v) })} />
            </Field>
          </div>
        </>
      )}
      {tab === 'questions' && <Questions list={c.questions} onChange={(q) => set({ questions: q })} />}
      {tab === 'payment' && (
        <>
          {!meta.data.stripe && (
            <div className="tc-warn">
              <Icon name="card" size={16} /> Stripe is not connected yet. <Link to="settings/stripe">Settings → Stripe</Link> — connect it to enable payments at booking.
            </div>
          )}
          <Field label="Payment at booking" tour="team-payment">
            <Select value={c.payment.mode} onChange={(v) => setPay({ mode: v })} options={[['none', 'None — appointment is free'], ['full', 'Full price upfront'], ['deposit', 'Deposit upfront']]} />
          </Field>
          {c.payment.mode !== 'none' && (
            <>
              <div className="grid3">
                <Money label="Price (gross)" cents={c.payment.amount_cents} onChange={(v) => setPay({ amount_cents: v })} hint="What the customer pays for the full appointment" />
                {c.payment.mode === 'deposit' && <Money label="Deposit (gross)" cents={c.payment.deposit_cents} onChange={(v) => setPay({ deposit_cents: v })} hint="Paid when booking" />}
                <Field label="Currency">
                  <Select value={c.payment.currency} onChange={(v) => setPay({ currency: v })} options={['EUR', 'CHF', 'USD', 'GBP']} />
                </Field>
                <Field label="Tax rate (%)" hint="Blank uses the default from invoice settings">
                  <Input type="number" min={0} max={100} value={c.payment.tax_rate ?? ''} placeholder="Default" onChange={(v) => setPay({ tax_rate: v === '' ? null : Number(v) })} />
                </Field>
              </div>
              <Field label="Invoice description" hint="Blank uses the calendar name">
                <Input value={c.payment.title} onChange={(v) => setPay({ title: v })} />
              </Field>
              <div className="grid2">
                <Field label="Hold time (minutes)" hint="How long the appointment stays reserved while payment is pending. It becomes available again afterward.">
                  <Input type="number" min={30} max={1440} value={c.payment.hold_minutes} onChange={(v) => setPay({ hold_minutes: Number(v) })} />
                </Field>
                <Field label="Cancellation — refund" hint="Applies when the customer cancels within the cancellation window (Video & rules tab).">
                  <Select value={c.payment.refund} onChange={(v) => setPay({ refund: v })} options={[['auto', 'Refund automatically through Stripe'], ['manual', 'Manual — notify the team'], ['none', 'No refund']]} />
                </Field>
              </div>
              <p className="muted small">The appointment is confirmed after payment. A paid invoice then appears in the Invoices area. Set the cancellation and refund policy text in the “Video & rules” tab.</p>
            </>
          )}
        </>
      )}
      {tab === 'video' && (
        <>
          <Field label="Video link" tour="team-video">
            <Select value={c.video} onChange={(v) => set({ video: v })} options={[['none', 'No video link'], ['meet', 'Google Meet'], ['zoom', 'Zoom'], ['teams', 'Microsoft Teams'], ['static', 'Fixed location or link (from “General”)']]} />
          </Field>
          <VideoHint video={c.video} meta={meta.data} members={draft.members} />
          <h3 className="tx-h">Cancellations and rescheduling</h3>
          <div className="tx-checks">
            <Check checked={c.allow_cancel} onChange={(v) => set({ allow_cancel: v })} label="Customers can cancel online" />
            <Check checked={c.allow_reschedule} onChange={(v) => set({ allow_reschedule: v })} label="Customers can reschedule online" />
          </div>
          <div className="grid2">
            <Field label="Allow cancellation until … hours before" hint="0 = until the start time">
              <Input type="number" min={0} value={c.cancel_cutoff_hours} onChange={(v) => set({ cancel_cutoff_hours: Number(v) })} />
            </Field>
            <Field label="Allow rescheduling until … hours before" hint="0 = until the start time">
              <Input type="number" min={0} value={c.reschedule_cutoff_hours} onChange={(v) => set({ reschedule_cutoff_hours: Number(v) })} />
            </Field>
          </div>
          <Field label="Cancellation and refund policy" hint="Shown on the booking and appointment pages, for example, “Free cancellation up to 24 hours before.”">
            <Textarea value={c.policy_text} onChange={(v) => set({ policy_text: v })} rows={3} />
          </Field>
          <Field label="Consent text">
            <Textarea value={c.consent_text} onChange={(v) => set({ consent_text: v })} rows={2} />
          </Field>
          <Check checked={c.show_hosts} onChange={(v) => set({ show_hosts: v })} label="Include hosts in the confirmation" />
          {c.kind !== 'group' && (
            <MoreFields id="tc-durations" values={[(c.durations ?? []).length ? 'x' : '']} label="Multiple appointment durations">
              <Field label="Additional durations (minutes)" hint="For example, 60 or 90. Visitors choose on the booking page. The duration under “General” is the default. Not available for calendars with payments.">
                <DurationsInput value={c.durations ?? []} onChange={(durations) => set({ durations })} />
              </Field>
            </MoreFields>
          )}
          {c.kind !== 'group' && (
            <MoreFields id="tc-multi" values={[(c.multi_max ?? 0) > 1 ? 'x' : '']} label="Book multiple appointments at once">
              <Field label="Appointments per booking (maximum)" hint="1 = one appointment. Visitors can select multiple times and book them in one form — all or none. Not available for calendars with payments.">
                <Input type="number" min={1} max={5} value={Math.max(1, c.multi_max ?? 0)} onChange={(v) => set({ multi_max: Number(v) })} />
              </Field>
            </MoreFields>
          )}
          {c.kind !== 'group' && (
            <MoreFields id="tc-guests" values={[c.guests_max || '']} label="Guests">
              <Field label="Guests per booking (maximum)" hint="0 = off. Guests receive an invitation with the appointment; they are not saved as contacts.">
                <Input type="number" min={0} max={10} value={c.guests_max ?? 0} onChange={(v) => set({ guests_max: Number(v) })} />
              </Field>
            </MoreFields>
          )}
        </>
      )}
    </div>
  );
}

function VideoHint({ video, meta, members }: { video: string; meta: any; members: any[] }) {
  const info = (p: any) => meta.people.find((x: any) => x.id === p.user_id);
  if (video === 'meet' || video === 'teams') {
    const key = video === 'meet' ? 'google' : 'microsoft';
    const ok = members.filter((m) => info(m)?.[key] || m.connected?.[key]);
    return (
      <p className={ok.length ? 'muted small' : 'tc-warn'}>
        {video === 'meet' ? 'Google Meet' : 'Microsoft Teams'}: the link is created in the host’s connected {video === 'meet' ? 'Google' : 'Outlook'} calendar.{' '}
        {ok.length ? `Connected: ${ok.map((m) => m.name).join(', ')}.` : 'No one on the team has connected a calendar yet (Settings → My account), so no link can be created.'}
      </p>
    );
  }
  if (video === 'zoom')
    return meta.zoom ? (
      <p className="muted small">Zoom is connected; a meeting is created for each appointment.</p>
    ) : (
      <p className="tc-warn">
        Zoom is not set up yet. <Link to="apps">Apps → Direct connections</Link>
      </p>
    );
  if (video === 'static') return <p className="muted small">The contact receives the fixed location or link from the “General” tab (Location / Meeting link).</p>;
  return null;
}

// --- members ---------------------------------------------------------------------------------------------------------------

function Members({ members, onChange, people, weighted, label, calId, onLinked }: { members: any[]; onChange: (m: any[]) => void; people: any[]; weighted: boolean; label: string; calId: string; onLinked: () => void }) {
  const [add, setAdd] = useState('');
  const [hoursFor, setHoursFor] = useState('');
  const free = people.filter((p) => !members.some((m) => m.user_id === p.id));
  const upd = (i: number, patch: Record<string, unknown>) => onChange(members.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  return (
    <div className="tc-members" data-tour="team-members">
      <h3 className="tx-h">{label}</h3>
      {members.length === 0 && <Empty>No members yet — select people below.</Empty>}
      {members.map((m, i) => {
        const p = people.find((x) => x.id === m.user_id);
        const conn = p ?? m.connected ?? {};
        const linked = m.connected?.linked;
        return (
          <div key={m.user_id} className="tc-member">
            <div className="tc-member-main">
              <div className="grow">
                <strong>{m.name}</strong>
                {p?.me && <span className="muted"> (ich)</span>}
                <div className="tc-conn">
                  {conn.google && <Badge tone="green">Google verbunden</Badge>}
                  {conn.microsoft && <Badge tone="green">Outlook verbunden</Badge>}
                  {!conn.google && !conn.microsoft && <Badge tone="yellow">No calendar connected — only appointments here count</Badge>}
                  {(conn.google || conn.microsoft) && !linked && <Badge tone="gray">Not linked to this calendar yet</Badge>}
                </div>
              </div>
              {weighted && <Stepper value={m.weight} label={`Gewicht von ${m.name}`} onChange={(v) => upd(i, { weight: v })} />}
              <button type="button" className={`tx-btn${m.hours ? ' on' : ''}`} aria-expanded={hoursFor === m.user_id} onClick={() => setHoursFor(hoursFor === m.user_id ? '' : m.user_id)}>
                <Icon name="schedule" size={16} /> {m.hours ? 'Eigene Zeiten' : 'Zeiten'}
              </button>
              <button type="button" className="tx-btn" aria-label={`Move ${m.name} up`} disabled={i === 0} onClick={() => onChange(members.flatMap((x, j) => (j === i - 1 ? [members[i], x] : j === i ? [] : [x])))}>
                <Icon name="up" size={16} />
              </button>
              <button type="button" className="tx-btn danger" aria-label={`${m.name} entfernen`} onClick={() => onChange(members.filter((_, j) => j !== i))}>
                <Icon name="trash" size={16} />
              </button>
            </div>
            {p?.me && (conn.google || conn.microsoft) && !linked && (
              <button
                type="button"
                className="tx-btn"
                onClick={async () => {
                if (await act(() => api.post(`/api/team-calendars/${calId}/link-me`, {}), 'Your calendar is linked')) onLinked();
                }}
              >
                <Icon name="link" size={16} /> Link my calendar
              </button>
            )}
            {hoursFor === m.user_id && (
              <div className="tc-member-hours">
                <Check checked={!!m.hours} onChange={(v) => upd(i, { hours: v ? { mon: [['09:00', '17:00']], tue: [['09:00', '17:00']], wed: [['09:00', '17:00']], thu: [['09:00', '17:00']], fri: [['09:00', '17:00']] } : null })} label="Book only during this person's hours (otherwise use calendar hours)" />
                {m.hours && <HoursGrid value={m.hours} onChange={(h) => upd(i, { hours: h })} />}
              </div>
            )}
          </div>
        );
      })}
      <div className="tx-inline">
        <select aria-label="Add person" value={add} onChange={(e) => setAdd(e.target.value)}>
          <option value="">Add a person…</option>
          {free.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="tx-btn primary"
          disabled={!add}
          onClick={() => {
            const p = people.find((x) => x.id === add);
            if (p) onChange([...members, { user_id: p.id, name: p.name, weight: 1, hours: null, connected: { google: p.google, microsoft: p.microsoft, linked: false } }]);
            setAdd('');
          }}
        >
          Add
        </button>
      </div>
      {people.length === 0 && <p className="muted small">People appear here when they have access to the Calendars area (Settings → Team).</p>}
    </div>
  );
}

function Waitlist({ calId }: { calId: string }) {
  const list = useLoad(() => api.get<any[]>(`/api/team-calendars/${calId}/waitlist`), [calId]);
  if (!list.data?.length) return <p className="muted small">The waitlist is empty. When a spot opens, the first person receives an email with a booking link.</p>;
  return (
    <div className="tc-wait">
      <h3 className="tx-h">Waitlist</h3>
      {list.data.map((w) => (
        <div key={w.id} className="tx-away">
          <span className="grow">
            <strong>{[w.contact.first_name, w.contact.last_name].filter(Boolean).join(' ') || w.contact.email}</strong>
            <span className="muted"> · {dt(w.start_at)}</span>
            {w.status === 'offered' && <Badge tone="blue">Platz angeboten</Badge>}
          </span>
          <button
            type="button"
            className="tx-btn"
            onClick={async () => {
              if (await act(() => api.del(`/api/team-calendars/waitlist/${w.id}`))) void list.reload();
            }}
          >
            Remove
          </button>
        </div>
      ))}
    </div>
  );
}

// --- questions --------------------------------------------------------------------------------------------------------------

function Questions({ list, onChange }: { list: any[]; onChange: (q: any[]) => void }) {
  const upd = (i: number, patch: Record<string, unknown>) => onChange(list.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  return (
    <div data-tour="team-questions">
      <p className="muted small">Questions appear on the booking page below the contact details. Answers are available on the appointment, in its notes, and in workflows ({'{{appointment.answers_text}}'}).</p>
      {list.length === 0 && <Empty>No questions yet — for example, “What is this appointment about?”</Empty>}
      {list.map((q, i) => (
        <div key={q.id || i} className="tc-question">
          <div className="tc-question-head">
            <Input value={q.label} aria-label="Question" placeholder="Question" onChange={(v) => upd(i, { label: v })} />
            <Select value={q.type} onChange={(v) => upd(i, { type: v })} options={QTYPES} />
          </div>
          {(q.type === 'choice' || q.type === 'multi') && (
            <Field label="Answer options (one per line)">
              <Textarea value={Array.isArray(q.options) ? q.options.join('\n') : q.options} rows={3} onChange={(v) => upd(i, { options: v.split('\n') })} />
            </Field>
          )}
          <Field label="Hilfetext (optional)">
            <Input value={q.help} onChange={(v) => upd(i, { help: v })} />
          </Field>
          {i > 0 && <QuestionCondition q={q} earlier={list.slice(0, i)} onChange={(show_if) => upd(i, { show_if })} />}
          <div className="tc-question-foot">
            <Check checked={q.required} onChange={(v) => upd(i, { required: v })} label="Required" />
            <span className="grow" />
            <button type="button" className="tx-btn" aria-label="Move question up" disabled={i === 0} onClick={() => onChange(list.flatMap((x, j) => (j === i - 1 ? [list[i], x] : j === i ? [] : [x])))}>
              <Icon name="up" size={16} />
            </button>
            <button type="button" className="tx-btn" aria-label="Move question down" disabled={i === list.length - 1} onClick={() => onChange(list.flatMap((x, j) => (j === i ? [list[i + 1]] : j === i + 1 ? [list[i]] : [x])))}>
              <Icon name="down" size={16} />
            </button>
            <button type="button" className="tx-btn danger" aria-label="Delete question" onClick={() => onChange(list.filter((_, j) => j !== i))}>
              <Icon name="trash" size={16} />
            </button>
          </div>
        </div>
      ))}
      <button type="button" className="tx-btn" disabled={list.length >= 20} onClick={() => onChange([...list, { id: '', label: '', type: 'text', required: false, options: [], help: '' }])}>
        + Add question
      </button>
    </div>
  );
}

/** Minutes as typed ("60, 90"); the list is taken over when the field is left. */
function DurationsInput({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const [text, setText] = useState(value.join(', '));
  return <Input value={text} onChange={setText} onBlur={() => onChange(text.split(/[\s,;]+/).filter(Boolean).map(Number).filter((n) => Number.isFinite(n) && n > 0))} placeholder="60, 90" inputMode="numeric" />;
}

/** Conditional logic: ask this question only when an earlier choice or yes/no question got one of the chosen answers. */
function QuestionCondition({ q, earlier, onChange }: { q: any; earlier: any[]; onChange: (v: { id: string; values: string[] } | undefined) => void }) {
  const refs = earlier.filter((x) => x.id && ['choice', 'multi', 'checkbox'].includes(x.type));
  const ref = refs.find((x) => x.id === q.show_if?.id);
  const answers: string[] = ref ? (ref.type === 'checkbox' ? ["Yes", "No"] : (Array.isArray(ref.options) ? ref.options : []).filter(Boolean)) : [];
  const values: string[] = q.show_if?.values ?? [];
  return (
    <MoreFields id={`tc-q-cond-${q.id || 'neu'}`} values={[q.show_if?.id]} label="Condition">
      {refs.length ? (
        <>
          <Field label="Ask only when this question…" hint="Save new choice questions before selecting them here.">
            <Select value={ref?.id ?? ''} onChange={(v) => onChange(v ? { id: v, values: [] } : undefined)} options={[['', 'Immer fragen'], ...refs.map((x) => [x.id, x.label || "Question"] as [string, string])]} />
          </Field>
          {ref && (
            <Field label="… so beantwortet wurde">
              {answers.map((a) => (
                <Check key={a} checked={values.includes(a)} onChange={(on) => onChange({ id: ref.id, values: on ? [...values, a] : values.filter((x) => x !== a) })} label={a} />
              ))}
            </Field>
          )}
        </>
      ) : (
        <p className="muted small">Conditions require a previously saved choice or yes/no question.</p>
      )}
    </MoreFields>
  );
}

// --- routing forms -----------------------------------------------------------------------------------------------------------

export function RoutingForms({ calendars }: { calendars: any[] }) {
  const list = useLoad(() => api.get<any[]>('/api/team-routing'), []);
  const [edit, setEdit] = useState<any>(null);
  return (
    <div data-tour="team-routing">
      <p className="muted">
        A routing form asks a question — “How can we help?” — and sends each person to the right calendar. Their answer is saved with the appointment.
      </p>
      <div className="actions">
        <button className="tx-btn primary" disabled={!calendars.length} onClick={() => setEdit({ name: '', question: 'How can we help?', intro: '', color: '#2563eb', options: [{ label: '', calendar_id: calendars[0]?.id ?? '' }, { label: '', calendar_id: calendars[0]?.id ?? '' }] })}>
        + Routing form
        </button>
      </div>
      {!list.data ? (
        <Spinner />
      ) : list.data.length === 0 ? (
        <Empty>No routing forms yet.</Empty>
      ) : (
        list.data.map((r) => (
          <div key={r.id} className="card tc-route">
            <div className="row" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <h2 style={{ margin: 0 }}>
                  {r.name} {!r.active && <Badge>inactive</Badge>}
                </h2>
                <span className="muted">
                  „{r.question}“ · {r.options.length} Antworten
                </span>
              </div>
              <div className="actions">
                <a className="tx-btn" href={r.url} target="_blank" rel="noreferrer">
                  Open ↗
                </a>
                <button className="tx-btn" onClick={() => setEdit(r)}>
                  Edit
                </button>
                <button className="tx-btn" onClick={() => act(() => api.patch(`/api/team-routing/${r.id}`, { active: !r.active })).then(list.reload)}>
                  {r.active ? "Deactivate" : 'Aktivieren'}
                </button>
                <button className="tx-btn danger" onClick={() => confirmAsk(`Delete “${r.name}”?`) && act(() => api.del(`/api/team-routing/${r.id}`)).then(list.reload)}>
                  Delete
                </button>
              </div>
            </div>
            <ul className="tc-route-opts">
              {r.options.map((o: any) => (
                <li key={o.id}>
                  {o.label} <span className="muted">→ {calendars.find((c) => c.id === o.calendar_id)?.name ?? '(calendar deleted)'}</span>
                </li>
              ))}
            </ul>
            <ShareLink url={r.url} title={`Routing form ${r.name}`} />
          </div>
        ))
      )}
      {edit && <RouteEditor route={edit} calendars={calendars} onClose={() => setEdit(null)} onSaved={() => (setEdit(null), list.reload())} />}
    </div>
  );
}

function RouteEditor({ route, calendars, onClose, onSaved }: { route: any; calendars: any[]; onClose: () => void; onSaved: () => void }) {
  const [r, setR] = useState<any>(structuredClone(route));
  const setOpt = (i: number, patch: Record<string, unknown>) => setR({ ...r, options: r.options.map((o: any, j: number) => (j === i ? { ...o, ...patch } : o)) });
  const save = async () => {
    const body = { name: r.name, question: r.question, intro: r.intro, color: r.color, options: r.options };
    const res = await act(() => (route.id ? api.patch(`/api/team-routing/${route.id}`, body) : api.post('/api/team-routing', body)), "Saved");
    if (res) onSaved();
  };
  return (
    <Modal
      title={route.id ? `Routing form: ${route.name}` : 'New routing form'}
      wide
      onClose={onClose}
      footer={
        <button className="tx-btn primary" onClick={save}>
          Save
        </button>
      }
    >
      <div className="tx-set">
        <div className="grid2">
          <Field label="Name (only visible to you)">
            <Input value={r.name} onChange={(v) => setR({ ...r, name: v })} placeholder="Anliegen" />
          </Field>
          <Field label="Colour">
            <input type="color" value={r.color} onChange={(e) => setR({ ...r, color: e.target.value })} />
          </Field>
        </div>
        <Field label="Question">
          <Input value={r.question} onChange={(v) => setR({ ...r, question: v })} />
        </Field>
        <Field label="Einleitung (optional)">
          <Textarea value={r.intro} onChange={(v) => setR({ ...r, intro: v })} rows={2} />
        </Field>
        <h3 className="tx-h">Antworten</h3>
        {r.options.map((o: any, i: number) => (
          <div key={o.id ?? i} className="tc-route-opt">
            <Input value={o.label} aria-label={`Answer ${i + 1}`} placeholder="e.g. I’d like a quote" onChange={(v) => setOpt(i, { label: v })} />
            <Select value={o.calendar_id} onChange={(v) => setOpt(i, { calendar_id: v })} options={calendars.map((c) => [c.id, c.name])} />
            <button type="button" className="tx-btn danger" aria-label="Remove answer" disabled={r.options.length <= 1} onClick={() => setR({ ...r, options: r.options.filter((_: any, j: number) => j !== i) })}>
              <Icon name="trash" size={16} />
            </button>
          </div>
        ))}
        <button type="button" className="tx-btn" disabled={r.options.length >= 12} onClick={() => setR({ ...r, options: [...r.options, { label: '', calendar_id: calendars[0]?.id ?? '' }] })}>
          + Answer
        </button>
      </div>
    </Modal>
  );
}
