import { useEffect, useState } from 'react';
import { api, dt, money } from '../api';
import { Badge, Check, Copy, Empty, Field, Input, Link, Modal, PageHead, Select, Spinner, Stat, Tabs, Textarea, act, useLoad } from '../ui';
import { Callout, Facts, Fold, Item, Panel, euroText, parseEuro } from './CreatorKit';
import { CollectTab, RunsTab, SeqBadge, TransfersTab, ymdDe } from './SepaRuns';
import './sepa.css';
import { SortableGrid } from '../sortable/Sortable';

/**
 * SEPA without a payment provider (docs/sepa.md): mandates per contact (paper or online with proof), collection runs with
 * pre-notification and pain.008 file, returns, transfer files (pain.001) for supplier invoices and payout lists, settings.
 */

const TONE: Record<string, 'gray' | 'green' | 'red' | 'blue' | 'yellow' | 'purple'> = { pending: 'yellow', active: 'green', suspended: 'red', revoked: 'gray', expired: 'gray', used: 'gray', final: 'gray' };
const MandateBadge = ({ m }: { m: { status: string; status_label: string } }) => <Badge tone={TONE[m.status] ?? 'gray'}>{m.status_label}</Badge>;

// --- contact picker ---------------------------------------------------------------------------------------------------------

function ContactPicker({ value, onChange }: { value: { id: string; name: string } | null; onChange: (c: { id: string; name: string } | null) => void }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<any[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) return setFound([]);
    const t = setTimeout(() => api.get(`/api/contacts?q=${encodeURIComponent(q.trim())}&limit=6`).then((r) => setFound(r.contacts ?? r ?? [])).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [q]);
  const label = (c: any) => [c.first_name, c.last_name].filter(Boolean).join(' ') || c.company || c.email || "Contact";
  if (value)
    return (
      <div className="sepa-picked">
        <strong>{value.name}</strong>
        <button type="button" className="btn secondary small" onClick={() => onChange(null)}>
          Change
        </button>
      </div>
    );
  return (
    <>
      <Field label="Search contacts">
        <Input value={q} onChange={setQ} placeholder="Name, company, or email" autoFocus />
      </Field>
      <div className="cr-list">
        {found.map((c) => (
          <Item key={c.id} onClick={() => onChange({ id: c.id, name: label(c) })}>
            <strong>{label(c)}</strong> {c.email && <span className="muted small">{c.email}</span>}
          </Item>
        ))}
      </div>
    </>
  );
}

// --- dialogs ------------------------------------------------------------------------------------------------------------------

function PaperDialog({ onClose, onSaved }: { onClose: () => void; onSaved: (id: string) => void }) {
  const [c, setC] = useState<{ id: string; name: string } | null>(null);
  const [f, setF] = useState<Record<string, string>>({ scheme: 'CORE', kind: 'RCUR', signed_at: new Date().toISOString().slice(0, 10), country: '' });
  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    const r = await act(() => api.post('/api/sepa/mandates', { ...f, contact_id: c?.id }), 'Mandate saved');
    if (r) onSaved(r.id);
  };
  return (
    <Modal
      title="Record paper mandate"
      onClose={onClose}
      footer={
        <button className="btn" onClick={save} disabled={!c} data-tour="sepa-paper-save">
          Save mandate
        </button>
      }
    >
      <p className="cr-hint">For mandates signed on paper (or as a PDF). Keep the original for up to 14 months after the last collection.</p>
      <ContactPicker value={c} onChange={(v) => (setC(v), v && !f.holder && set('holder')(v.name))} />
      {c && (
        <>
          <Field label="Kontoinhaber">
            <Input value={f.holder} onChange={set('holder')} maxLength={70} />
          </Field>
          <div className="row">
            <Field label="IBAN">
              <Input value={f.iban} onChange={set('iban')} placeholder="DE89 3704 0044 0532 0130 00" spellCheck={false} />
            </Field>
            <Field label="BIC (optional)" hint="Required outside the EEA (e.g. CH, GB)">
              <Input value={f.bic} onChange={set('bic')} maxLength={11} spellCheck={false} />
            </Field>
          </div>
          <div className="row">
            <Field label="Signed on">
              <Input type="date" value={f.signed_at} onChange={set('signed_at')} />
            </Field>
            <Field label="Place of signature">
              <Input value={f.signed_place} onChange={set('signed_place')} maxLength={60} />
            </Field>
          </div>
          <div className="row">
            <Field label="Collection type">
              <Select value={f.scheme} onChange={set('scheme')} options={[['CORE', 'Direct debit (CORE)'], ['B2B', 'Business direct debit (B2B)']]} />
            </Field>
            <Field label="Mandate type">
              <Select value={f.kind} onChange={set('kind')} options={[['RCUR', 'Recurring payments'], ['OOFF', 'One-time payment']]} />
            </Field>
          </div>
          <Field label="Mandate reference (optional)" hint="Leave blank and HyperLevel will assign the next number. The reference must match the signed paper mandate exactly.">
            <Input value={f.reference} onChange={set('reference')} maxLength={35} spellCheck={false} />
          </Field>
          <Fold title="Account holder address (required outside the EEA)">
            <Field label="Street address">
              <Input value={f.street} onChange={set('street')} />
            </Field>
            <div className="row">
              <Field label="Postcode">
                <Input value={f.postal_code} onChange={set('postal_code')} />
              </Field>
              <Field label="City">
                <Input value={f.city} onChange={set('city')} />
              </Field>
              <Field label="Country code">
                <Input value={f.country} onChange={set('country')} maxLength={2} placeholder="DE" />
              </Field>
            </div>
          </Fold>
        </>
      )}
    </Modal>
  );
}

function RequestDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [c, setC] = useState<{ id: string; name: string } | null>(null);
  const [scheme, setScheme] = useState('CORE');
  const [kind, setKind] = useState('RCUR');
  const [send, setSend] = useState(true);
  const [done, setDone] = useState<any>(null);
  const go = async () => {
    const r = await act(() => api.post('/api/sepa/mandates/request', { contact_id: c?.id, scheme, kind, send }), 'Online mandate created');
    if (r) (setDone(r), onSaved());
  };
  return (
    <Modal
      title="Request online mandate"
      onClose={onClose}
      footer={
        done ? (
          <button className="btn" onClick={onClose}>
            Done
          </button>
        ) : (
          <button className="btn" onClick={go} disabled={!c} data-tour="sepa-request-send">
            Create link
          </button>
        )
      }
    >
      {done ? (
        <>
          <Callout tone={done.mail && !done.mail.sent ? 'warn' : 'info'}>{done.mail ? (done.mail.sent ? 'The link has been sent by email.' : `Not sent: ${done.mail.error}`) : 'Share the link with the contact.'}</Callout>
          <Field label={`Mandate link ${done.reference}`}>
            <div className="sepa-link">
              <code>{done.capture_url}</code>
              <Copy text={done.capture_url} />
            </div>
          </Field>
          <p className="muted small">Valid until {dt(done.capture_expires_at)}. The contact reads the mandate, enters their account details, and confirms. HyperLevel records the time, IP network, browser fingerprint, and text checksum.</p>
        </>
      ) : (
        <>
          <p className="cr-hint">The contact receives a personal link to a page with the mandate text. They enter their account details there; the IBAN is masked in your list.</p>
          <ContactPicker value={c} onChange={setC} />
          {c && (
            <>
              <div className="row">
                <Field label="Collection type">
                  <Select value={scheme} onChange={setScheme} options={[['CORE', 'Direct debit (CORE)'], ['B2B', 'Business direct debit (B2B)']]} />
                </Field>
                <Field label="Mandate type">
                  <Select value={kind} onChange={setKind} options={[['RCUR', 'Recurring payments'], ['OOFF', 'One-time payment']]} />
                </Field>
              </div>
              <Check checked={send} onChange={setSend} label="Email the link to the contact now" />
            </>
          )}
        </>
      )}
    </Modal>
  );
}

function MandateDialog({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { data: m, reload } = useLoad(() => api.get(`/api/sepa/mandates/${id}`), [id]);
  if (!m)
    return (
      <Modal title="SEPA mandate" onClose={onClose}>
        <Spinner />
      </Modal>
    );
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    if (await act(fn, ok)) (reload(), onChanged());
  };
  const revoke = () => {
    const reason = window.prompt('Why is the mandate ending? (e.g. “Customer revoked it”)', '');
    if (reason !== null) void run(() => api.post(`/api/sepa/mandates/${id}/revoke`, { reason }), 'Mandate revoked');
  };
  const proof = m.proof ?? {};
  const live = ['pending', 'active', 'suspended'].includes(m.status);
  return (
    <Modal
      title={`SEPA mandate ${m.reference}`}
      wide
      onClose={onClose}
      footer={
        <>
          {m.status === 'suspended' && (
            <button className="btn" onClick={() => run(() => api.post(`/api/sepa/mandates/${id}/reactivate`), 'Mandate reactivated')}>
              Reactivate
            </button>
          )}
          {m.status === 'active' && m.kind === 'RCUR' && m.next_seq !== 'FRST' && (
            <button className="btn secondary" onClick={() => run(() => api.patch(`/api/sepa/mandates/${id}`, { final_next: !m.final_next }), m.final_next ? 'Resume recurring collections' : 'Next collection is final')}>
              {m.final_next ? 'Resume recurring collections' : 'Make next collection final'}
            </button>
          )}
          {live && (
            <button className="btn danger" onClick={revoke}>
              Revoke
            </button>
          )}
        </>
      }
    >
      <Facts
        rows={[
          ["Contact", m.contact ? <Link to={`contacts/${m.contact_id}`}>{m.contact.name}</Link> : 'Not assigned'],
          ['Status', <MandateBadge key="s" m={m} />],
          ['Next collection', m.next_seq ? <SeqBadge key="q" seq={m.next_seq} label={m.next_seq_label} /> : ''],
          ['Collection type', m.scheme_label],
          ['Mandate type', m.kind === 'OOFF' ? 'One-time payment' : 'Recurring payments'],
          ['Kontoinhaber', m.holder],
          ['IBAN', m.iban],
          ['BIC', m.bic],
          ["Postal address", [m.street, [m.postal_code, m.city].filter(Boolean).join(' '), m.country].filter(Boolean).join(', ')],
          ["Signed", m.signed_at ? `${ymdDe(m.signed_at)}${m.signed_place ? ` in ${m.signed_place}` : ''}` : ''],
          ['Created via', m.source === 'online' ? 'Online mandate link' : m.source === 'import' ? 'Import' : 'Paper mandate'],
          ['First / last collection', m.first_used_at ? `${ymdDe(m.first_used_at)} / ${ymdDe(m.last_used_at)}` : ''],
          ['Expires', m.expires_on ? `${ymdDe(m.expires_on)} (36 months without a collection)` : ''],
          ["Ended", m.ended_at ? `${dt(m.ended_at)}${m.end_reason ? ` – ${m.end_reason}` : ''}` : ''],
        ]}
      />
      {m.status === 'pending' && (
        <Panel title="Mandate link" sub={m.capture_url ? `Valid until ${dt(m.capture_expires_at)}` : 'The link has expired.'}>
          {m.capture_url && (
            <div className="sepa-link">
              <code>{m.capture_url}</code>
              <Copy text={m.capture_url} />
            </div>
          )}
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn secondary" onClick={() => run(() => api.post(`/api/sepa/mandates/${id}/link`, { send: true }), 'New link sent')}>
              Send new link by email
            </button>
            <button className="btn secondary" onClick={() => run(() => api.post(`/api/sepa/mandates/${id}/link`, {}), 'New link created')}>
              Create new link only
            </button>
          </div>
        </Panel>
      )}
      {proof.method === 'online' && (
        <Fold title="Proof of consent" open>
          <Facts
            rows={[
              ["Time", dt(proof.signed_at)],
              ['IP network', proof.ip_net || '–'],
              ['Browser fingerprint', proof.ua_digest || '–'],
              ['Text checksum (SHA-256)', <code key="h" className="sepa-hash">{proof.text_hash}</code>],
            ]}
          />
        </Fold>
      )}
      {m.text && (
        <Fold title="Mandate text">
          <div className="sepa-text">{m.text}</div>
        </Fold>
      )}
      <h4 className="sepa-h4">Collections</h4>
      <div className="cr-list">
        {m.collections.map((x: any) => (
          <Item key={x.id} side={<Badge tone={x.status === 'paid' ? 'green' : x.status === 'returned' ? 'red' : x.status === 'dropped' ? 'gray' : 'yellow'}>{x.status === 'paid' ? 'Paid' : x.status === 'returned' ? `Returned ${x.return_code}` : x.status === 'dropped' ? 'Removed' : x.status === 'draft' ? 'Announced' : 'Submitted'}</Badge>}>
            <strong>{x.invoice_number || "Invoice"}</strong> · {money(x.amount_cents)} · {x.seq} <span className="muted small">due {ymdDe(x.exec_date)}</span>
          </Item>
        ))}
        {!m.collections.length && <p className="muted">No collections for this mandate yet.</p>}
      </div>
    </Modal>
  );
}

// --- tabs ------------------------------------------------------------------------------------------------------------------------

function MandatesTab({ reloadOverview }: { reloadOverview: () => void }) {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [dialog, setDialog] = useState<'' | 'paper' | 'online'>('');
  const [open, setOpen] = useState('');
  const list = useLoad(() => api.get(`/api/sepa/mandates?${new URLSearchParams({ ...(status ? { status } : {}), ...(q.trim() ? { q: q.trim() } : {}) })}`), [status, q]);
  const changed = () => (list.reload(), reloadOverview());
  return (
    <Panel
      wide
      title="Mandate"
      sub="A valid mandate is required for collections. A mandate expires after 36 months without a collection."
      tour="sepa-mandates"
      actions={
        <>
          <button className="btn" onClick={() => setDialog('online')} data-tour="sepa-new-online">
            Request online mandate
          </button>
          <button className="btn secondary" onClick={() => setDialog('paper')} data-tour="sepa-new-paper">
            Record paper mandate
          </button>
        </>
      }
    >
      <div className="row sepa-filter">
        <Field label="Search">
          <Input value={q} onChange={setQ} placeholder="Reference, account holder, contact" />
        </Field>
        <Field label="Status">
          <Select value={status} onChange={setStatus} options={[['', "All"], ['active', "Active"], ['pending', 'Awaiting signature'], ['suspended', 'Suspended'], ['ended', 'Ended / expired']]} />
        </Field>
      </div>
      {!list.data ? (
        <Spinner />
      ) : !list.data.length ? (
        <Empty>No mandates yet. Request an online mandate or record a signed paper mandate.</Empty>
      ) : (
        <div className="cr-list">
          {list.data.map((m: any) => (
            <Item key={m.id} onClick={() => setOpen(m.id)} side={<>{m.next_seq && <SeqBadge seq={m.next_seq} />} <MandateBadge m={m} /></>}>
              <strong>{m.contact?.name ?? m.holder ?? "Contact"}</strong> <span className="muted small">{m.reference}</span>
              <div className="cr-sub">
                {m.scheme} · {m.kind === 'OOFF' ? 'one-time' : 'recurring'}
                {m.iban && ` · ${m.iban}`}
                {m.signed_at && ` · signed ${ymdDe(m.signed_at)}`}
                {m.status === 'pending' && !m.capture_url && ' · link expired'}
              </div>
            </Item>
          ))}
        </div>
      )}
      {dialog === 'paper' && <PaperDialog onClose={() => setDialog('')} onSaved={(mid) => (setDialog(''), changed(), setOpen(mid))} />}
      {dialog === 'online' && <RequestDialog onClose={() => setDialog('')} onSaved={changed} />}
      {open && <MandateDialog id={open} onClose={() => setOpen('')} onChanged={changed} />}
    </Panel>
  );
}

function SettingsTab({ onSaved }: { onSaved: () => void }) {
  const { data, reload } = useLoad(() => api.get('/api/sepa/settings'), []);
  const [f, setF] = useState<any>(null);
  const [fee, setFee] = useState('');
  useEffect(() => {
    if (data) (setF(data.settings), setFee(euroText(data.settings.return_fee_cents)));
  }, [data]);
  if (!data || !f) return <Spinner />;
  const set = (k: string) => (v: unknown) => setF((x: any) => ({ ...x, [k]: v }));
  const save = async () => {
    const cents = fee.trim() ? parseEuro(fee) : 0;
    if (cents === null) return act(() => Promise.reject(new Error('Fee: enter an amount such as 3.50')));
    if (await act(() => api.put('/api/sepa/settings', { ...f, return_fee_cents: cents, prenotify_days: Number(f.prenotify_days), capture_days: Number(f.capture_days) }), "Settings saved")) (reload(), onSaved());
  };
  const cr = data.creditor;
  return (
    <div className="cr-panels">
      <Panel title="Creditor" sub="You can apply for a creditor ID from the Deutsche Bundesbank online at no charge." tour="sepa-creditor">
        <Field label="Creditor identifier" hint="e.g. DE98ZZZ09999999999 – validated using its check digits">
          <Input value={f.creditor_id} onChange={set('creditor_id')} spellCheck={false} maxLength={40} />
        </Field>
        <Field label="Creditor name" hint={`Blank: ${cr.name || 'Name from billing settings'}`}>
          <Input value={f.creditor_name} onChange={set('creditor_name')} maxLength={70} />
        </Field>
        <div className="row">
          <Field label="Your IBAN" hint={cr.iban && !f.iban ? `Blank: ${cr.iban} (billing settings)` : 'The account used to receive direct debits and send transfers'}>
            <Input value={f.iban} onChange={set('iban')} spellCheck={false} />
          </Field>
          <Field label="Eigene BIC (optional)">
            <Input value={f.bic} onChange={set('bic')} spellCheck={false} maxLength={11} />
          </Field>
        </div>
        <Field label="Default collection type">
          <Select value={f.default_scheme} onChange={set('default_scheme')} options={[['CORE', 'Direct debit (CORE) – consumers and businesses'], ['B2B', 'Business direct debit (B2B) – businesses only, no right to dispute']]} />
        </Field>
      </Panel>
      <Panel title="Pre-notification" sub="Customers are notified of the amount and date before each collection. The default is 14 days; a shorter period (at least 1 day) is allowed only if stated in the mandate. HyperLevel adds the period to the mandate text." tour="sepa-lead">
        <Field label="Notice period (days)">
          <Input type="number" min={1} max={60} value={f.prenotify_days} onChange={set('prenotify_days')} />
        </Field>
        <Check checked={f.prenotify_email} onChange={set('prenotify_email')} label="Email the pre-notification when creating a run" />
        <Field label="Subject">
          <Input value={f.prenotify_subject} onChange={set('prenotify_subject')} />
        </Field>
        <Field label="Body" hint="Placeholders: {{due_date}}, {{total}}, {{items}}, {{iban}} (masked), {{mandate_reference}}, {{creditor_id}}, {{creditor_name}}, {{contact.first_name}}, {{location.name}}">
          <Textarea value={f.prenotify_body} onChange={set('prenotify_body')} rows={10} />
        </Field>
      </Panel>
      <Panel title="Mandates and files">
        <div className="row">
          <Field label="Mandate reference prefix" hint="e.g. M- → M-2026-000001">
            <Input value={f.mandate_prefix} onChange={set('mandate_prefix')} maxLength={12} />
          </Field>
          <Field label="Mandate link validity (days)">
            <Input type="number" min={1} max={365} value={f.capture_days} onChange={set('capture_days')} />
          </Field>
        </div>
        <Check checked={f.batch_booking} onChange={set('batch_booking')} label="Batch booking: show one amount per run on the bank statement (otherwise each collection appears separately, which is easier to reconcile)" />
        <Field label="Suggested return fee (€)" hint="Shown in the return dialog; pass on actual bank costs only.">
          <Input value={fee} onChange={setFee} placeholder="0,00" inputMode="decimal" />
        </Field>
      </Panel>
      <div className="sepa-savebar">
        <button className="btn" onClick={save} data-tour="sepa-save">
          Save settings
        </button>
      </div>
    </div>
  );
}

export function Sepa({ tab: tabParam }: { tab?: string }) {
  const TABS: [string, string][] = [
    ['mandates', 'Mandate'],
    ['collect', 'Collections'],
    ['runs', 'Runs'],
    ['transfers', 'Transfers'],
    ['settings', "Settings"],
  ];
  const [tab, setTab] = useState(TABS.some(([k]) => k === tabParam) ? tabParam! : 'mandates');
  const [openRun, setOpenRun] = useState('');
  const overview = useLoad(() => api.get('/api/sepa/overview'), []);
  const o = overview.data;
  return (
    <div className="cr sepa">
      <PageHead title="SEPA" sub="Collect direct debits using your own mandates and create transfer files without a payment provider. Upload the files through online banking." />
      {o && (
        <SortableGrid id="sepa-stats" className="sepa-stats" data-tour="sepa-stats">
          <Stat label="Active mandates" value={o.mandates.active} sub={o.mandates.pending ? `${o.mandates.pending} awaiting signature` : undefined} />
          <Stat label="Ready to collect" value={money(o.candidates.total_cents)} sub={`${o.candidates.count} invoices`} />
          <Stat label="Submitted, outstanding" value={money(o.submitted_open.total_cents)} sub={`${o.submitted_open.count} collections`} />
          <Stat label="Returned (30 days)" value={o.returns_30d.count} sub={o.returns_30d.count ? money(o.returns_30d.total_cents) : undefined} />
        </SortableGrid>
      )}
      {o && !o.ready && (
        <Callout tone="warn">
          <strong>Not ready to collect yet:</strong> {o.problems.join(' · ')}{' '}
          <button className="btn secondary small" onClick={() => setTab('settings')}>
            Open settings
          </button>
        </Callout>
      )}
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      {tab === 'mandates' && <MandatesTab reloadOverview={overview.reload} />}
      {tab === 'collect' && <CollectTab onCreated={(id) => (overview.reload(), setOpenRun(id), setTab('runs'))} />}
      {tab === 'runs' && <RunsTab open={openRun} setOpen={setOpenRun} onChanged={overview.reload} />}
      {tab === 'transfers' && <TransfersTab />}
      {tab === 'settings' && <SettingsTab onSaved={overview.reload} />}
    </div>
  );
}
