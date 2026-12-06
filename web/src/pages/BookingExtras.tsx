import { useState } from 'react';
import { api } from '../api';
import { Check, Field, Input, Link, Select, Textarea, useLoad } from '../ui';
import './quickwins.css';

/** Calendar editor parts for Calendly-style booking rules: limits, date-specific hours, several reminders, follow-up and no-show messages. All of it lives in the calendar's settings. */

type SetS = (patch: Record<string, any>) => void;
type Windows = [string, string][];

export function LimitsEditor({ s, setS }: { s: any; setS: SetS }) {
  return (
    <div className="qw-box" data-tour="calendar-limits">
      <h3>Booking limits</h3>
      <p className="muted small">When the limit is reached, the day (or entire week) is removed from the booking page. Canceled appointments do not count. 0 = unlimited. Applies to individual appointments; team event types use each member’s availability.</p>
      <div className="grid2">
        <Field label="Maximum bookings per day">
          <Input type="number" min={0} max={500} value={s.limit_day ?? 0} onChange={(v) => setS({ limit_day: Number(v) || 0 })} />
        </Field>
        <Field label="Maximum bookings per week (Mon–Sun)">
          <Input type="number" min={0} max={500} value={s.limit_week ?? 0} onChange={(v) => setS({ limit_week: Number(v) || 0 })} />
        </Field>
      </div>
    </div>
  );
}

/** Holidays (a closed day) and extra hours (other windows on one day) – they replace the weekly hours of that date. */
export function OverridesEditor({ s, setS }: { s: any; setS: SetS }) {
  const ov: Record<string, Windows> = s.date_overrides ?? {};
  const [day, setDay] = useState('');
  const set = (next: Record<string, Windows>) => setS({ date_overrides: next });
  const days = Object.keys(ov).sort();
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="qw-box" data-tour="calendar-overrides">
      <h3>Date overrides</h3>
      <p className="muted small">Set holidays, time off, or special hours for specific dates. These replace the weekly hours for that date; past dates are cleaned up automatically.</p>
      {days.map((d) => {
        const w = ov[d];
        const closed = w.length === 0;
        return (
          <div className="override-row" key={d}>
            <strong>{new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })}</strong>
            <Select value={closed ? 'closed' : 'hours'} onChange={(v) => set({ ...ov, [d]: v === 'closed' ? [] : [['09:00', '17:00']] })} options={[["closed", "Closed (e.g. holiday)"], ["hours", "Different hours"]]} />
            {!closed && (
              <span className="override-windows">
                {w.map((win, i) => (
                  <span className="row" key={i} style={{ alignItems: 'center', gap: 4 }}>
                    <input type="time" value={win[0]} aria-label="From" onChange={(e) => set({ ...ov, [d]: w.map((x, j) => (j === i ? [e.target.value, x[1]] : x)) })} />–
                    <input type="time" value={win[1]} aria-label="To" onChange={(e) => set({ ...ov, [d]: w.map((x, j) => (j === i ? [x[0], e.target.value] : x)) })} />
                    <button type="button" className="icon-btn" disabled={w.length < 2} aria-label="Remove time slot" onClick={() => set({ ...ov, [d]: w.filter((_, j) => j !== i) })}>
                      ✕
                    </button>
                  </span>
                ))}
                <button type="button" className="btn small ghost" onClick={() => set({ ...ov, [d]: [...w, ['13:00', '17:00']] })}>
                  + Time slot
                </button>
              </span>
            )}
            <button type="button" className="icon-btn" aria-label={`Remove ${d}`} onClick={() => set(Object.fromEntries(Object.entries(ov).filter(([k]) => k !== d)))}>
              ✕
            </button>
          </div>
        );
      })}
      <div className="row" style={{ alignItems: 'center', gap: 8, marginTop: 8 }}>
        <input type="date" value={day} min={today} aria-label="Date" onChange={(e) => setDay(e.target.value)} />
        <button type="button" className="btn small secondary" disabled={!day || day < today || !!ov[day]} onClick={() => (set({ ...ov, [day]: [] }), setDay(''))}>
          + Add date
        </button>
      </div>
    </div>
  );
}

/** Several reminders (24 h and 1 h before …), each by e-mail and/or SMS. Without a list the calendar keeps its single "Erinnerung" of before. */
export function RemindersEditor({ s, setS }: { s: any; setS: SetS }) {
  const loc = useLoad(() => api.get('/api/location').catch(() => null), []);
  const provider = loc.data?.settings?.sms?.provider;
  const smsReady = !!provider && provider !== 'log';
  const list: any[] = s.reminders ?? (Number(s.reminder_hours) > 0 ? [{ hours: Number(s.reminder_hours), email: true, sms: false }] : []);
  const set = (next: any[]) => setS({ reminders: next, reminder_hours: next.length ? Math.max(...next.map((r) => Number(r.hours) || 0)) : 0 });
  const free = [24, 1, 48, 2, 72, 4, 12].find((h) => !list.some((r) => Number(r.hours) === h)) ?? 6;
  return (
    <div className="qw-box" data-tour="calendar-reminders">
      <h3>Reminders</h3>
      <p className="muted small">
        Up to 5 reminders, for example 24 hours and 1 hour before, by email and/or SMS. If an appointment is booked after a reminder was due, that reminder is skipped. If multiple reminders fall at the same time, only the next one is sent.
        {!smsReady && (
          <>
            {' '}
            No SMS provider is configured. SMS reminders will be sent after you connect one under <Link to="settings/channels">Settings</Link>.
          </>
        )}
      </p>
      {list.map((r, i) => (
        <div className="reminder-row" key={i}>
          <span className="row" style={{ alignItems: 'center', gap: 6 }}>
            <input type="number" min={0.25} max={720} step={0.25} value={r.hours} aria-label="Hours before" onChange={(e) => set(list.map((x, j) => (j === i ? { ...x, hours: Number(e.target.value) } : x)))} />
            <span>hours before</span>
          </span>
          <Check checked={!!r.email} onChange={(v) => set(list.map((x, j) => (j === i ? { ...x, email: v } : x)))} label="Email" />
          <Check checked={!!r.sms} onChange={(v) => set(list.map((x, j) => (j === i ? { ...x, sms: v } : x)))} label={smsReady ? 'SMS' : 'SMS (no provider)'} />
          <button type="button" className="icon-btn" aria-label="Remove reminder" onClick={() => set(list.filter((_, j) => j !== i))}>
            ✕
          </button>
        </div>
      ))}
      {list.length < 5 && (
        <button type="button" className="btn small secondary" onClick={() => set([...list, { hours: free, email: true, sms: false }])}>
          + Reminder
        </button>
      )}
      {list.length > 0 && (
        <>
          <Field label="Email subject">
            <Input value={s.reminder_subject} onChange={(v) => setS({ reminder_subject: v })} />
          </Field>
          <Field label="Email body">
            <Textarea value={s.reminder_body} onChange={(v) => setS({ reminder_body: v })} rows={5} />
          </Field>
          <Field label="SMS message" hint="Keep it short (up to 480 characters). Leave blank to use the default with appointment and management links.">
            <Textarea value={s.reminder_sms_body} onChange={(v) => setS({ reminder_sms_body: v })} rows={2} maxLength={480} placeholder="Reminder: {{calendar.name}} on {{appointment.start_text}}. Cancel or reschedule: {{appointment.manage_url}}" />
          </Field>
        </>
      )}
    </div>
  );
}

const AFTER = {
  followup: {
    title: 'Follow up after appointment',
    hint: 'Send a thank-you message a few hours after confirmed appointments marked as attended. Canceled and missed appointments are excluded. Only appointments ending after this is enabled are included. Do not disturb settings are respected.',
    subject: 'Thank you for your appointment: {{calendar.name}}',
    body: 'Hi {{contact.first_name}},\n\nThank you for meeting with us for “{{calendar.name}}” on {{appointment.start_text}}. If you have any questions, just reply to this message.\n\n{{location.name}}',
    sms: 'Thank you for your appointment “{{calendar.name}}” on {{appointment.start_text}}. Get in touch if you have questions. {{location.name}}',
  },
  noshow: {
    title: "No-show",
    hint: 'Send immediately when an appointment is marked as a no-show, once per appointment, with a link to book again ({{appointment.booking_url}}). Do not disturb settings are respected.',
    subject: 'We missed you',
    body: 'Hi {{contact.first_name}},\n\nWe were unable to meet with you for “{{calendar.name}}” on {{appointment.start_text}}. Book another appointment here: {{appointment.booking_url}}\n\n{{location.name}}',
    sms: 'We missed you at your appointment on {{appointment.start_text}}. Book another time: {{appointment.booking_url}} — {{location.name}}',
  },
} as const;

/** Follow-up after the appointment, and the message for no-shows. */
export function AfterEditor({ kind, s, setS }: { kind: 'followup' | 'noshow'; s: any; setS: SetS }) {
  const d = AFTER[kind];
  const v = s[kind] ?? { enabled: false, hours: kind === 'followup' ? 2 : 0, email: true, sms: false, subject: '', body: '', sms_body: '' };
  const set = (patch: Record<string, any>) => setS({ [kind]: { ...v, ...patch } });
  return (
    <div className="qw-box" data-tour={`calendar-${kind}`}>
      <h3>{d.title}</h3>
      <p className="muted small">{d.hint}</p>
      <Check checked={!!v.enabled} onChange={(x) => set({ enabled: x })} label={kind === 'followup' ? 'Send follow-up message' : 'Send a message to contacts who missed their appointment'} />
      {v.enabled && (
        <>
          {kind === 'followup' && (
            <Field label="Hours after the appointment ends">
              <Input type="number" min={0} max={720} step={0.5} value={v.hours} onChange={(x) => set({ hours: Number(x) })} />
            </Field>
          )}
          <div className="row" style={{ gap: 16 }}>
            <Check checked={v.email !== false} onChange={(x) => set({ email: x })} label="Email" />
            <Check checked={!!v.sms} onChange={(x) => set({ sms: x })} label="SMS (requires an SMS provider and phone number)" />
          </div>
          <Field label="Email subject">
            <Input value={v.subject} onChange={(x) => set({ subject: x })} placeholder={d.subject} />
          </Field>
          <Field label="Email body">
            <Textarea value={v.body} onChange={(x) => set({ body: x })} rows={5} placeholder={d.body} />
          </Field>
          {v.sms && (
            <Field label="SMS message">
              <Textarea value={v.sms_body} onChange={(x) => set({ sms_body: x })} rows={2} maxLength={480} placeholder={d.sms} />
            </Field>
          )}
        </>
      )}
    </div>
  );
}
