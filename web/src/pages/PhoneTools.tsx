import { useEffect, useState } from 'react';
import { Icon } from '../icons';
import { api } from '../api';
import { Badge, Field, Input, Modal, Select, Spinner, act, toast, useLoad } from '../ui';
import { CallNotes } from './CallsNotes';
import './calls.css';

/**
 * In the browser phone during a call: notes (they stay with the call and land in the contact's notes) and handing the call over to a
 * colleague or a number – at once ("kalt") or with an announcement (the call waits on hold, the colleague hears who it is and presses 1).
 * Docs: docs/telephony.md.
 */

/** Notes and hand-over buttons under the call controls. */
export function CallTools({ callId, open, onTransfer }: { callId: string; open: boolean; onTransfer: () => void }) {
  const [notes, setNotes] = useState(false);
  return (
    <div className="phone-tools">
      <div className="phone-controls">
        <button className={`phone-ctl${notes ? ' on' : ''}`} onClick={() => setNotes(!notes)} aria-pressed={notes} title="Call notes">
          <Icon name="note" size={18} />
          <span>Note</span>
        </button>
        <button className="phone-ctl" onClick={onTransfer} disabled={!open || !callId} title={callId ? 'Transfer to a colleague or another number' : 'Transfer is available after the call connects'}>
          <Icon name="callOut" size={18} />
          <span>Transfer</span>
        </button>
      </div>
      {notes && (callId ? <CallNotes callId={callId} compact /> : <p className="muted small">Notes are available after the call connects.</p>)}
    </div>
  );
}

const STATE_TEXT: Record<string, string> = {
  ringing: 'Ringing …',
  accepted: 'Transferred – you can hang up.',
  declined: 'Not accepted (1 was not pressed).',
  failed: 'Could not transfer',
  done: 'Transferred.',
};

/** The hand-over dialog. `held`: the call already waits on hold (needed for the version with announcement). */
export function TransferModal({ callId, held, name, ensureHold, onAccepted, onClose }: { callId: string; held: boolean; name: string; ensureHold: () => Promise<boolean>; onAccepted: () => void; onClose: () => void }) {
  const people = useLoad(() => api.get<any[]>('/api/phone/colleagues').catch(() => []), []);
  const [to, setTo] = useState('');
  const [number, setNumber] = useState('');
  const [mode, setMode] = useState(held ? 'warm' : 'cold');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<any>(null);

  // Ringing: ask until the colleague has answered or it failed.
  useEffect(() => {
    if (status?.status !== 'ringing') return;
    const t = setInterval(async () => {
      const r = await api.get(`/api/phone/calls/${encodeURIComponent(callId)}/transfer`).catch(() => null);
      if (r && r.id) {
        setStatus(r);
        if (r.status === 'accepted' || r.status === 'done') onAccepted();
      }
    }, 2000);
    return () => clearInterval(t);
  }, [status?.status, callId]);

  const target = to ? { type: 'user', id: to } : { type: 'number', id: number };
  const go = async () => {
    setBusy(true);
    if (mode === 'warm' && !held && !(await ensureHold())) {
      setBusy(false);
      return toast('Could not put the call on hold.');
    }
    const r = await act(() => api.post(`/api/phone/calls/${encodeURIComponent(callId)}/transfer`, { to: target, mode, note }));
    setBusy(false);
    if (r) {
      setStatus(r);
      if (r.mode === 'cold') onAccepted();
    }
  };
  const ready = to || number.trim();
  return (
    <Modal
      title={`Transfer: ${name}`}
      onClose={onClose}
      footer={
        status ? (
          <button className="btn" onClick={onClose}>
            Close
          </button>
        ) : (
          <button className="btn" disabled={busy || !ready} onClick={go}>
            {mode === 'cold' ? 'Transfer now' : 'Start transfer'}
          </button>
        )
      }
    >
      {status ? (
        <div className="phone-transfer-state" role="status">
          <strong>{status.target_label}</strong>: {status.mode === 'cold' && status.status === 'ringing' ? 'Transferring the caller.' : STATE_TEXT[status.status] ?? status.status}
          {status.error && <div className="muted">{status.error}</div>}
          {status.status === 'ringing' && <Spinner />}
          {(status.status === 'declined' || status.status === 'failed') && <p className="small">The caller remains on hold with music. Select “Resume” to return to the call.</p>}
        </div>
      ) : (
        <>
          <Field label="Transfer to">
            <Select
              value={to}
              onChange={(v) => (setTo(v), v && setNumber(''))}
              placeholder="Select a colleague …"
              options={(people.data ?? []).map((u) => [u.id, `${u.name}${u.online ? '' : ' (unavailable)'}`])}
            />
          </Field>
          {!to && (
            <Field label="Number" hint="Include the country code, e.g. +1 555…">
              <Input value={number} onChange={setNumber} placeholder="+49…" inputMode="tel" />
            </Field>
          )}
          <Field label="Transfer method">
            <Select
              value={mode}
              onChange={setMode}
              options={[
                ['cold', 'Transfer immediately – ring the destination directly'],
                ['warm', 'Announced transfer – the caller waits with music while the recipient hears who is calling and presses 1 to accept'],
              ]}
            />
          </Field>
          {mode === 'warm' && (
            <>
              <Field label="Message for the recipient (read aloud)">
                <Input value={note} onChange={setNote} maxLength={300} placeholder="e.g. Question about an invoice" />
              </Field>
              {!held && <p className="muted small">The call will be put on hold during the transfer.</p>}
            </>
          )}
          {people.data?.some((u) => !u.online) && <Badge>Colleagues with the browser phone closed are unavailable.</Badge>}
        </>
      )}
    </Modal>
  );
}
