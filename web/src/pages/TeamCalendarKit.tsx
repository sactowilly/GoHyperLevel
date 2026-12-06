import { useState } from 'react';
import './teamtools.css';
import { Icon } from '../icons';
import { api, money } from '../api';
import { Badge, Field, Modal, Spinner, Textarea, act, toast, useLoad } from '../ui';

/**
 * Team calendar appointment details: hosts, video link, payment, booking answers, and cancel/reschedule actions.
 * booking page, and cancelling (with refund) or moving an appointment. The editor for types, teams, questions, payment and
 * video lives in TeamCalendarEditor (loaded when needed).
 */

export const KIND_TEXT: Record<string, string> = { single: 'One-on-one', round_robin: "Round robin", collective: 'Collective', group: 'Group / class' };

const PAY_STATUS: Record<string, [string, 'green' | 'blue' | 'yellow' | 'red' | 'gray']> = {
  paid: ["Paid", 'green'],
  waived: ['Payment waived', 'gray'],
  refunded: ["Refunded", 'blue'],
  refund_pending: ["Refund pending", 'yellow'],
};

export function KindBadge({ t }: { t?: any }) {
  if (!t || t.kind === 'single') return null;
  return <Badge tone="purple">{KIND_TEXT[t.kind] ?? t.kind}</Badge>;
}

/** What the team cares about besides the time: hosts, video, payment, answers. */
export function ApptDetails({ a }: { a: any }) {
  const hosts: { id: string; name: string }[] = a.hosts ?? [];
  const pay = a.payment;
  const answers: { id: string; label: string; value: string }[] = a.answers ?? [];
  const video = a.meeting_url as string;
  const isUrl = /^https?:\/\//i.test(video || '');
  if (!hosts.length && !pay && !answers.length && !video && !a.meeting_state) return null;
  return (
    <div className="tc-appt">
      {hosts.length > 0 && (
        <span className="tc-chip" title="Gastgeber">
          <Icon name="contact" size={12} /> {hosts.map((h) => h.name).join(', ')}
        </span>
      )}
      {video && (
        <span className="tc-chip">
          <Icon name="video" size={12} />
          {isUrl ? (
            <a href={video} target="_blank" rel="noreferrer">
              Video link
            </a>
          ) : (
            video
          )}
        </span>
      )}
      {a.meeting_state === 'pending' && (
        <span className="tc-chip warn">
          <Icon name="wait" size={12} /> Video link is being created
        </span>
      )}
      {a.meeting_state === 'failed' && (
          <span className="tc-chip late" title="The contact received the fixed location from the calendar">
            Video link failed
        </span>
      )}
      {pay && PAY_STATUS[pay.status] && (
        <span className={`tc-chip pay-${PAY_STATUS[pay.status][1]}`}>
          <Icon name="card" size={12} /> {PAY_STATUS[pay.status][0]}
          {pay.amount_cents ? ` · ${money(pay.mode === 'deposit' ? (pay.due_cents ?? pay.amount_cents) : pay.amount_cents, pay.currency)}${pay.mode === 'deposit' ? ' deposit' : ''}` : ''}
        </span>
      )}
      {answers.length > 0 && (
        <details className="tc-answers">
          <summary>Antworten ({answers.length})</summary>
          <dl>
            {answers.map((x) => (
              <div key={x.id}>
                <dt>{x.label}</dt>
                <dd>{x.value}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </div>
  );
}

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { weekday: 'long', day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' });

/** Cancel an appointment: reason, and – when it was paid – whether the money goes back. */
export function CancelModal({ a, onClose, onDone }: { a: any; onClose: () => void; onDone: () => void }) {
  const paid = a.payment?.status === 'paid';
  const [reason, setReason] = useState('');
  const [refund, setRefund] = useState(true);
  const [busy, setBusy] = useState(false);
  const amount = a.payment ? money(a.payment.due_cents ?? a.payment.amount_cents, a.payment.currency) : '';
  const go = async () => {
    setBusy(true);
    const r = await act(() => api.post<{ refund: string }>(`/api/team-calendars/appointments/${a.id}/cancel`, { reason, ...(paid ? { refund } : {}) }));
    setBusy(false);
    if (!r) return;
    toast(r.refund === 'refunded' ? 'Canceled — payment refunded' : r.refund === 'manual' ? 'Canceled — refund the payment in the Stripe dashboard' : "Appointment canceled");
    onDone();
  };
  return (
    <Modal
      title="Cancel appointment"
      onClose={onClose}
      footer={
        <>
          <button className="tx-btn" onClick={onClose}>
            Back
          </button>
          <button className="tx-btn danger" disabled={busy} onClick={go}>
            Cancel appointment
          </button>
        </>
      }
    >
      <p>
        <strong>{a.title}</strong>
        <br />
        <span className="muted">{when(a.start_at)}</span>
      </p>
      <p className="muted small">The contact will receive an email, the time will become available again{a.hosts?.length ? ' and the hosts will be notified' : ''}.</p>
      <Field label="Reason (included in the email, optional)">
        <Textarea value={reason} onChange={setReason} rows={3} />
      </Field>
      {paid && (
        <label className="tc-refund">
          <input type="checkbox" checked={refund} onChange={(e) => setRefund(e.target.checked)} />
          <span>
            Refund <strong>{amount}</strong> through Stripe
            <small className="muted"> — the invoice will be canceled.</small>
          </span>
        </label>
      )}
    </Modal>
  );
}

/** Move an appointment to another free time of its calendar (the host stays when free, otherwise another one takes over). */
export function MoveModal({ a, onClose, onDone }: { a: any; onClose: () => void; onDone: () => void }) {
  const tomorrow = new Date(Date.now() + 864e5);
  const [day, setDay] = useState(new Date(a.start_at) > new Date() ? a.start_at.slice(0, 10) : tomorrow.toISOString().slice(0, 10));
  const slots = useLoad(() => api.get<any>(`/api/team-calendars/${a.calendar_id}/slots?from=${day}&days=1`), [day]);
  const tz = slots.data?.timezone;
  const list: { start: string; hosts: { name: string }[] }[] = slots.data?.days?.[0]?.slots ?? [];
  const move = async (start: string) => {
    const r = await act(() => api.post(`/api/team-calendars/appointments/${a.id}/reschedule`, { start }), "Appointment rescheduled");
    if (r) onDone();
  };
  return (
    <Modal title="Move appointment" onClose={onClose}>
      <p>
        <strong>{a.title}</strong>
        <br />
        <span className="muted">Current time: {when(a.start_at)}</span>
      </p>
      <Field label="Date" hint={tz ? `Times in ${tz}` : undefined}>
        <input type="date" value={day} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDay(e.target.value)} />
      </Field>
      {slots.loading && !slots.data ? (
        <Spinner />
      ) : list.length ? (
        <div className="tc-slots" role="group" aria-label="Available times">
          {list.map((s) => (
            <button key={s.start} type="button" className="tc-slot" onClick={() => move(s.start)}>
              <strong>{new Date(s.start).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: tz })}</strong>
              {s.hosts?.length > 0 && <small>{s.hosts.map((h) => h.name).join(', ')}</small>}
            </button>
          ))}
        </div>
      ) : (
        <p className="muted">No times are available on this date. Choose another day.</p>
      )}
    </Modal>
  );
}
