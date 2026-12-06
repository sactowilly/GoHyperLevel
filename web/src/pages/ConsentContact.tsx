import { useState } from 'react';
import { api, currentLocation, dt } from '../api';
import { Badge, Check, Copy, Empty, Field, Input, Modal, Select, Spinner, Textarea, act, toast, useLoad } from '../ui';

/** The consent tab of a contact: status per channel and purpose, the history with its proof, and the actions (record, withdraw, ask again, export). */

const STATUS: Record<string, [string, 'green' | 'yellow' | 'red' | 'gray']> = {
  confirmed: ["Confirmed", 'green'],
  pending: ['Confirmation pending', 'yellow'],
  revoked: ["Revoke", 'red'],
  unknown: ["Unknown", 'gray'],
};
const ACTION: Record<string, string> = { granted: 'Consent granted', confirmed: 'Confirmed (double opt-in)', revoked: 'Revoked', declined: 'Declined', expired: 'Confirmation expired', reset: 'Reset', legacy: 'Legacy (no proof)' };
const SOURCE: Record<string, string> = { form: 'Form', funnel: 'Funnel', webinar: 'Webinar', community: 'Community', import: 'Import', api: 'API', manual: 'Manual', unsubscribe: 'Unsubscribe link', preferences: 'Preferences page', doi: 'Confirmation link', checkout: 'Order', cmp: 'Cookie banner', system: 'System' };
const PURPOSE: Record<string, string> = { newsletter: 'Newsletter', marketing: 'Advertising & offers', webinar: 'Webinar updates', community: 'Community', transactional: 'Service & contract', statistics: 'Analytics', external_media: 'External media', '*': 'all purposes' };
const CHANNEL_PURPOSES: Record<string, string[]> = { email: ['newsletter', 'marketing', 'webinar', 'community'], sms: ['marketing', 'webinar'], whatsapp: ['marketing', 'webinar'], phone: ['marketing'], tracking: ['statistics', 'marketing', 'external_media'] };
const CHANNELS: [string, string][] = [['email', 'Email'], ['sms', 'SMS'], ['whatsapp', 'WhatsApp'], ['phone', 'Phone']];
const CHANNEL: Record<string, string> = { email: 'Email', sms: 'SMS', whatsapp: 'WhatsApp', phone: 'Phone', tracking: 'Tracking' };

export function StatusBadge({ status }: { status: string }) {
  const [label, tone] = STATUS[status] ?? STATUS.unknown;
  return <Badge tone={tone}>{label}</Badge>;
}

function RecordDialog({ contact, onClose, onDone, mode }: { contact: any; onClose: () => void; onDone: () => void; mode: 'granted' | 'revoked' }) {
  const [channel, setChannel] = useState('email');
  const [purposes, setPurposes] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [text, setText] = useState('');
  const [proof, setProof] = useState('');
  const [doi, setDoi] = useState(false);
  const options = CHANNEL_PURPOSES[channel];
  const give = mode === 'granted';
  const submit = async () => {
    const r = await act(() => api.post(`/api/contacts/${contact.id}/consent`, { action: mode, channel, purposes, note, text: text || undefined, proof_url: proof || undefined, doi: give ? doi : undefined }), give ? (doi ? 'Sending confirmation email' : 'Consent saved') : 'Withdrawal saved');
    if (r) onDone();
  };
  return (
    <Modal
      title={give ? 'Record consent' : 'Record withdrawal'}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" onClick={submit} disabled={give ? !doi && !note.trim() && !text.trim() : false} data-tour="consent-record-save">
            {give ? (doi ? 'Send confirmation email' : "Save") : 'Save withdrawal'}
          </button>
        </>
      }
    >
      <div className="grid2">
        <Field label="Channel">
          <Select value={channel} onChange={(v) => (setChannel(v), setPurposes([]))} options={give ? CHANNELS.map(([k, l]) => [k, l]) : [['all', "All channels"], ...CHANNELS]} />
        </Field>
        <Field label="Purpose" hint={give ? undefined : 'Leave all unchecked to select every purpose'}>
          <div>
            {(channel === 'all' ? [] : options).map((p) => (
              <Check key={p} checked={purposes.includes(p)} onChange={(v) => setPurposes(v ? [...purposes, p] : purposes.filter((x) => x !== p))} label={PURPOSE[p]} />
            ))}
          </div>
        </Field>
      </div>
      {give && (
        <>
          <Field label="Proof" hint="How and when did the person consent? Consent without proof may not hold up in court.">
            <Textarea value={note} onChange={setNote} placeholder="e.g. Explicitly agreed by phone on 2026-03-12; call notes recorded by …" />
          </Field>
          <Field label="Consent wording (optional)">
            <Textarea value={text} onChange={setText} placeholder="I would like to receive the newsletter by email." />
          </Field>
          <Field label="Proof link (optional)">
            <Input value={proof} onChange={setProof} placeholder="https://…" />
          </Field>
          {channel === 'email' && <Check checked={doi} onChange={setDoi} label="Request double opt-in instead (the person receives a confirmation email; consent counts only after they click)" />}
        </>
      )}
      {!give && <Field label="Note (optional)"><Textarea value={note} onChange={setNote} placeholder="z. B. Per E-Mail widerrufen am …" /></Field>}
    </Modal>
  );
}

export function ContactConsent({ contactId }: { contactId: string }) {
  const { data, reload } = useLoad(() => api.get(`/api/contacts/${contactId}/consent`), [contactId]);
  const [modal, setModal] = useState<'granted' | 'revoked' | null>(null);
  if (!data) return <Spinner />;
  const loc = encodeURIComponent(currentLocation());
  const base = `/api/contacts/${encodeURIComponent(contactId)}/consent`;
  const email = data.channels.email;
  return (
    <div data-tour="contact-consent">
      <div className="row" style={{ marginBottom: 10 }}>
        <div className="grow muted small">
          Sending policy: {data.policy === 'confirmed' ? 'confirmed consent only' : 'confirmed and legacy records without proof'}.
          {email.status === 'unknown' && email.legacy && <> No proof is recorded for this contact (source: {data.contact.source || 'unknown'}).</>}
        </div>
        <div className="actions">
          <button className="btn small" onClick={() => setModal('granted')} data-tour="consent-record">
            Record consent
          </button>
          <button className="btn small secondary" onClick={() => setModal('revoked')}>
            Record withdrawal
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 10, alignItems: 'stretch' }} data-tour="consent-channels">
        {Object.entries(data.channels as Record<string, any>).map(([ch, s]) => (
          <div key={ch} className="card" style={{ padding: 12, margin: 0 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>{s.channel_label}</strong>
              <StatusBadge status={s.status} />
            </div>
            {(s.reason || s.since) && (
              <div className="muted small">
                {s.reason}
                {s.since ? `${s.reason ? ' · ' : ''}since ${dt(s.since)}` : ''}
              </div>
            )}
            <div className="small" style={{ marginTop: 6 }}>
              {Object.entries(s.purposes as Record<string, any>)
                .filter(([p, x]) => p !== 'transactional' && (x.status !== 'unknown' || ch === 'email'))
                .map(([p, x]) => (
                  <div key={p}>
                    {PURPOSE[p]}: <StatusBadge status={x.status} />
                  </div>
                ))}
            </div>
          </div>
        ))}
      </div>

      {data.contact.dnd && (
        <p className="muted small" style={{ marginTop: 8 }}>
          Do not disturb is active; this counts as a withdrawal for all channels.{' '}
          <a href="#" onClick={async (e) => (e.preventDefault(), (await act(() => api.post(base, { action: 'reset', note: 'Team lifted the block' }), 'Block removed')) && reload())}>
            Remove block (status: unknown)
          </a>
        </p>
      )}

      {data.doi.filter((x: any) => x.status === 'pending').map((x: any) => (
        <div key={x.id} className="card" style={{ marginTop: 10, padding: 12 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span>
              Email confirmation pending since {dt(x.requested_at)} <span className="muted small">(expires {dt(x.expires_at)})</span>
            </span>
            <button className="btn small secondary" onClick={async () => (await act(() => api.post(`${base}/doi`, { doi_id: x.id }), 'Confirmation email sent again')) && reload()}>
              Resend email
            </button>
          </div>
        </div>
      ))}
      {email.status !== 'confirmed' && email.status !== 'pending' && data.contact.email && (
        <p className="small" style={{ marginTop: 10 }}>
          <a href="#" onClick={async (e) => (e.preventDefault(), (await act(() => api.post(`${base}/doi`, { purposes: ['newsletter'] }), 'Sending confirmation email')) && reload())}>
            Request consent with double opt-in
          </a>{' '}
          <span className="muted">– only use this if the person asked to confirm their consent or agreed to do so.</span>
        </p>
      )}

      <div className="row" style={{ margin: '14px 0 6px', justifyContent: 'space-between' }}>
        <strong>History & proof</strong>
        <div className="actions">
          <a className="btn small secondary" href={`${base}/export.pdf?locationId=${loc}`} data-tour="consent-export">
            Export proof as PDF
          </a>
          <a className="btn small secondary" href={`${base}/export.csv?locationId=${loc}`}>
            as CSV
          </a>
          <Copy text={data.preferences_url} label="Preferences page link" />
        </div>
      </div>
      {!data.events.length ? (
        <Empty>No consent events yet. New signups through forms, webinars, the API, or imports will appear here with their source, time, and text.</Empty>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }} data-tour="consent-history">
          {data.events.map((e: any) => (
            <li key={e.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
                <Badge tone={e.action === 'revoked' || e.action === 'expired' ? 'red' : e.action === 'granted' && e.doi_required ? 'yellow' : e.action === 'granted' || e.action === 'confirmed' ? 'green' : 'gray'}>{e.action === 'granted' && e.doi_required ? 'Requested (double opt-in)' : ACTION[e.action] ?? e.action}</Badge>
                <span className="muted small">{dt(e.created_at)}</span>
              </div>
              <div className="small" style={{ marginTop: 4 }}>
                {CHANNEL[e.channel] ?? e.channel} · {PURPOSE[e.purpose] ?? e.purpose} – {SOURCE[e.source_kind] ?? e.source_kind}
                {e.source_label ? `: ${e.source_label}` : ''}
              </div>
              <div className="small muted">
                {e.text && (
                  <div title={e.text}>
                    „{e.text.length > 140 ? `${e.text.slice(0, 140)}…` : e.text}“{e.text_version ? ` (Version ${e.text_version})` : ''}
                  </div>
                )}
                {e.note && <div>{e.note}</div>}
                {(e.ip_net || e.proof_url) && (
                  <div>
                    {e.ip_net ? `IP range ${e.ip_net}` : ''}
                    {e.ip_net && e.proof_url ? ' · ' : ''}
                    {e.proof_url && (
                      <a href={e.proof_url} target="_blank" rel="noopener noreferrer">
                        Proof link
                      </a>
                    )}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {modal && <RecordDialog contact={data.contact} mode={modal} onClose={() => setModal(null)} onDone={() => (setModal(null), reload(), toast('Updated'))} />}
    </div>
  );
}
