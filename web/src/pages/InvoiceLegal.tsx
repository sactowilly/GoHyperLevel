import { useState } from 'react';
import { Icon } from '../icons';
import { api, currentLocation, d, money } from '../api';
import { Badge, Check, Field, Input, Link, Modal, Select, Spinner, Textarea, act, confirmAsk, navigate, toast, useLoad } from '../ui';
import { useT } from '../i18n';

/**
 * The invoicing parts of the invoice screen that come with the GoBD rules: the lock banner, finalising, Storno, credit notes,
 * payments, the legal fields (service date, tax treatment, VAT ID, Leitweg-ID, Skonto, partial/final invoice), the downloads
 * (PDF, XRechnung) and the audit trail. Every dialog is a Modal (✕ and Esc close it).
 */

export const toCents = (v: string) => Math.round(parseFloat(String(v).replace(',', '.')) * 100) || 0;
export const fromCents = (c: number) => (c / 100).toFixed(2);
const loc = () => encodeURIComponent(currentLocation());
const ymd = (iso?: string | null) => (iso ? String(iso).slice(0, 10) : '');

export const STATE_LABEL: Record<string, [string, 'gray' | 'green' | 'red' | 'blue' | 'yellow' | 'purple']> = {
  draft: ['Entwurf', 'gray'],
  open: ['offen', 'yellow'],
  partially_paid: ["partly paid", 'blue'],
  paid: ['bezahlt', 'green'],
  cancelled: ['storniert', 'red'],
  credited: ['gutgeschrieben', 'gray'],
  discarded: ['verworfen', 'gray'],
  accepted: ['angenommen', 'green'],
};

export const TYPE_LABEL: Record<string, string> = { standard: "Invoice", partial: "Partial invoice", final: "Final invoice" };

/** Invoice settings and the lists the editor needs (tax modes, units, ranges), loaded once per screen. */
export function useInvoiceSettings() {
  return useLoad(() => api.get<any>('/api/invoice-settings'), []);
}

// --- banner ----------------------------------------------------------------------------------------------------------------------------

export function LockBar({ inv }: { inv: any }) {
  const verify = async () => {
    const r = await act(() => api.get<any>(`/api/invoices/${inv.id}/verify`));
    if (r) toast(r.ok ? 'Unchanged ✓ — the SHA-256 checksum matches' : `Warning: ${r.checks.filter((c: any) => !c.ok).map((c: any) => c.name).join(', ')} differ from the finalized version`);
  };
  if (inv.status === 'void' && !inv.locked) return <div className="card notice-card" data-tour="invoice-lock">This draft was discarded before an invoice number was assigned.</div>;
  if (!inv.locked) return null;
  return (
    <div className="card notice-card lockbar" data-tour="invoice-lock">
      <Icon name="lock" />
      <div>
        <strong>{inv.doc_title} {inv.number} finalised</strong> on {d(inv.finalised_at)}
        {inv.doc_hash && <span className="muted mono"> · SHA-256 {String(inv.doc_hash).slice(0, 12)}…</span>}
        <div className="muted small">
          Line items, amounts, and customer details are locked. You can still change the note, due date, and payment link.
          {inv.kind === 'invoice' && inv.status !== 'void' ? ' Corrections require a cancellation invoice or credit note.' : ''}
          {inv.status === 'void' && inv.storno_id && (
            <>
              {' '}
              Storniert durch <Link to={`invoices/${inv.storno_id}`}>Cancellation invoice</Link>.
            </>
          )}
          {inv.state === 'credited' && ' Fully credited — the invoice is closed, and the credit notes are listed beside it.'}
          {inv.ref && (
            <>
              {' '}
              Reference: <Link to={`invoices/${inv.ref.id}`}>{inv.ref.number}</Link>.
            </>
          )}
        </div>
      </div>
      <button className="btn small secondary" onClick={verify}>
        Verify checksum
      </button>
    </div>
  );
}

// --- finalising --------------------------------------------------------------------------------------------------------------------------

export function FinaliseModal({ inv, onClose, onDone, send, email }: { inv: any; onClose: () => void; onDone: (r: any) => void; send?: boolean; email?: string }) {
  const pre = useLoad(() => api.get<any>(`/api/invoices/${inv.id}/precheck`), [inv.id]);
  const [busy, setBusy] = useState(false);
  const p = pre.data;
  const blocked = !!p && (p.errors.length > 0 || (p.strict && p.warnings.length > 0));
  const go = async () => {
    setBusy(true);
    const r = await act(() => api.post<any>(send ? `/api/invoices/${inv.id}/send` : `/api/invoices/${inv.id}/finalise`, {}), send ? 'Finalized and sent' : 'Invoice finalized');
    setBusy(false);
    if (r) {
      if (r.warnings?.length) toast(`Warning: ${r.warnings[0]}`);
      onDone(r);
    }
  };
  return (
    <Modal
      title={`${inv.kind === 'credit_note' ? 'Credit note' : 'Invoice'} ${send ? 'finalize and send' : 'finalize'}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" data-tour="invoice-finalise-go" disabled={busy || !p || blocked} onClick={go}>
            <Icon name={send ? 'send' : 'lock'} /> {send ? 'Finalize and send' : 'Finalize now'}
          </button>
        </>
      }
    >
      {!p ? (
        <Spinner />
      ) : (
        <>
          <p style={{ marginTop: 0 }}>
            When finalized, this {inv.kind === 'credit_note' ? 'credit note' : 'invoice'} receives its permanent number
            {p.next_number ? (
              <>
                {' '}
                (<strong>{p.next_number}</strong>)
              </>
            ) : null}{' '}
            — sequentially, with no gaps. {send && email ? <>It will then be emailed to <strong>{email}</strong>. </> : null}The following rules apply:
          </p>
          <ul className="small" style={{ paddingLeft: 18 }}>
            <li>Line items, amounts, customer details, and tax treatment are locked (only the note and due date remain editable).</li>
            <li>A SHA-256 checksum and snapshot preserve this version.</li>
            <li>It cannot be deleted. Corrections require a cancellation invoice or credit note.</li>
          </ul>
          {p.errors.length > 0 && (
            <div className="notice-warn">
              <strong>Still missing:</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {p.errors.map((e: string) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
          )}
          {p.warnings.length > 0 && (
            <div className="notice-warn">
              <strong>{p.strict ? 'Required information is missing (strict validation is enabled):' : 'Please review:'}</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {p.warnings.map((e: string) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
              <div className="small">Add the sender’s address and tax number under Settings → Invoices.</div>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}

// --- Storno ------------------------------------------------------------------------------------------------------------------------------

export function StornoModal({ inv, onClose, onDone }: { inv: any; onClose: () => void; onDone: (r: any) => void }) {
  const [reason, setReason] = useState('');
  const [send, setSend] = useState(false);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const r = await act(() => api.post<any>(`/api/invoices/${inv.id}/storno`, { reason, send }), 'Cancellation invoice created');
    setBusy(false);
    if (r) {
      if (r.send_error) toast(`Cancellation invoice created, but sending failed: ${r.send_error}`);
      onDone(r);
    }
  };
  return (
    <Modal
      title={`Cancel invoice ${inv.number}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn danger" disabled={busy} onClick={go}>
            Create cancellation invoice
          </button>
        </>
      }
    >
      <p style={{ marginTop: 0 }}>
        A <strong>cancellation invoice</strong> will be created with its own number, a reference to {inv.number}, and amounts with reversed signs ({money(-inv.total_cents, inv.currency)}). The original invoice will be cancelled and the accounting entries reversed. This cannot be undone.
      </p>
      <Field label="Reason (shown on the document)">
        <Textarea value={reason} onChange={setReason} placeholder="e.g. Incorrect recipient, service not provided" />
      </Field>
      <Check checked={send} onChange={setSend} label="Email the cancellation invoice to the customer now" />
      {inv.paid_cents > 0 && <p className="notice-warn">{money(inv.paid_cents, inv.currency)} has been paid toward this invoice. Arrange the refund separately.</p>}
    </Modal>
  );
}

// --- credit note --------------------------------------------------------------------------------------------------------------------------

export function CreditNoteModal({ inv, onClose }: { inv: any; onClose: () => void }) {
  const left = inv.total_cents - (inv.credited_cents ?? 0);
  const [rows, setRows] = useState<any[]>(() => inv.items.map((x: any) => ({ ...x, price: fromCents(x.price_cents), take: false })));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const picked = rows.filter((r) => r.take);
  const net = picked.reduce((a, r) => a + Math.round(Number(r.qty) * toCents(r.price)), 0);
  const gross = picked.reduce((a, r) => a + Math.round(Number(r.qty) * toCents(r.price)) + Math.round((Math.round(Number(r.qty) * toCents(r.price)) * (inv.tax_mode === 'standard' ? Number(r.tax_rate) : 0)) / 100), 0);
  const set = (i: number, patch: any) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const go = async () => {
    setBusy(true);
    const items = picked.map((r) => ({ name: r.name, description: r.description, qty: Number(r.qty), unit: r.unit, price_cents: toCents(r.price), tax_rate: r.tax_rate }));
    const r = await act(() => api.post<any>(`/api/invoices/${inv.id}/credit-note`, { items, reason }), 'Credit note draft created');
    setBusy(false);
    if (r) navigate(`invoices/${r.id}`);
  };
  // with credit notes there is no Storno any more: the rest is credited as one more credit note (the server makes its lines)
  const rest = async () => {
    setBusy(true);
    const r = await act(() => api.post<any>(`/api/invoices/${inv.id}/credit-note`, { remainder: true, reason }), 'Credit note draft created');
    setBusy(false);
    if (r) {
      if (r.warnings?.length) toast(r.warnings[0]);
      navigate(`invoices/${r.id}`);
    }
  };
  return (
    <Modal
      wide
      title={`Credit note for ${inv.number}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          {(inv.credited_cents ?? 0) > 0 && left > 0 && (
            <button className="btn secondary" disabled={busy} onClick={rest}>
              Credit remaining balance
            </button>
          )}
          <button className="btn" disabled={busy || !picked.length || gross <= 0 || gross > left} onClick={go}>
            Create credit note draft
          </button>
        </>
      }
    >
      <p className="muted small" style={{ marginTop: 0 }}>
        Select the line items to credit and adjust quantity and price (enter positive values; the credit note applies the deduction). You can edit the draft credit note before finalizing it. Remaining amount available to credit: {money(left, inv.currency)}.
      </p>
      <table className="t">
        <thead>
          <tr>
            <th style={{ width: 36 }}></th>
            <th>Item</th>
            <th style={{ width: 90 }}>Quantity</th>
            <th style={{ width: 120 }}>Net price (€)</th>
            <th style={{ width: 100, textAlign: 'right' }}>Net</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td>
                <input type="checkbox" checked={r.take} onChange={(e) => set(i, { take: e.target.checked })} aria-label="Credit this item" />
              </td>
              <td>{r.name}</td>
              <td>
                <Input type="number" value={r.qty} onChange={(v) => set(i, { qty: v, take: true })} />
              </td>
              <td>
                <Input value={r.price} onChange={(v) => set(i, { price: v, take: true })} inputMode="decimal" />
              </td>
              <td style={{ textAlign: 'right' }}>{money(Math.round(Number(r.qty) * toCents(r.price)), inv.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ textAlign: 'right' }}>
        Credit note net {money(net, inv.currency)} · gross <strong>{money(gross, inv.currency)}</strong>
        {gross > left && <span className="error"> — exceeds the remaining creditable amount</span>}
      </p>
      <Field label="Reason (shown on the document)">
        <Input value={reason} onChange={setReason} placeholder="e.g. Goodwill, quantity adjustment" />
      </Field>
    </Modal>
  );
}

// --- payments --------------------------------------------------------------------------------------------------------------------------------

export function PaymentModal({ inv, onClose, onDone }: { inv: any; onClose: () => void; onDone: (r: any) => void }) {
  const [amount, setAmount] = useState(fromCents(inv.open_cents));
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState('Bank transfer');
  const [note, setNote] = useState('');
  const [skonto, setSkonto] = useState(false);
  const [busy, setBusy] = useState(false);
  const hasSkonto = !!inv.skonto_percent && !!inv.skonto_days;
  const go = async () => {
    setBusy(true);
    const r = await act(() => api.post<any>(`/api/invoices/${inv.id}/payments`, { amount_cents: toCents(amount), paid_at: date ? `${date}T12:00:00.000Z` : undefined, method, note, skonto }), 'Payment recorded');
    setBusy(false);
    if (r) onDone(r);
  };
  return (
    <Modal
      title="Record payment"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={busy || toCents(amount) <= 0} onClick={go}>
            ✓ Save payment
          </button>
        </>
      }
    >
      <p className="muted small" style={{ marginTop: 0 }}>
        Open: <strong>{money(inv.open_cents, inv.currency)}</strong>. A smaller amount is a partial payment, and the invoice remains partially paid.
      </p>
      <div className="grid2">
        <Field label="Amount (€)">
          <Input value={amount} onChange={setAmount} inputMode="decimal" />
        </Field>
        <Field label="Payment date">
          <Input type="date" value={date} onChange={setDate} />
        </Field>
        <Field label="Method">
          <Select value={method} onChange={setMethod} options={['Bank transfer', 'Direct debit', 'Cash', 'PayPal', 'Card', 'Offset']} />
        </Field>
        <Field label="Note">
          <Input value={note} onChange={setNote} />
        </Field>
      </div>
      {hasSkonto && <Check checked={skonto} onChange={setSkonto} label={`Customer took a ${inv.skonto_percent}% early payment discount (${inv.skonto_days}-day term); the difference is recorded as a discount`} />}
    </Modal>
  );
}

export function PaymentsBox({ inv, onChanged }: { inv: any; onChanged: (r: any) => void }) {
  const rows: any[] = inv.payments ?? [];
  if (inv.kind !== 'invoice' || (!rows.length && !inv.paid_cents)) return null;
  const reverted = new Set(rows.filter((r) => r.kind === 'reversal').map((r) => r.reverses_id));
  return (
    <div className="stripe-box" data-tour="invoice-payments">
      <strong>
        <Icon name="card" /> Payments
      </strong>
      {rows.length === 0 && <p>Paid on {d(inv.paid_at)}.</p>}
      <table className="t" style={{ marginTop: 6 }}>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} style={reverted.has(r.id) ? { opacity: 0.55 } : undefined}>
              <td>{d(r.paid_at)}</td>
              <td>
                {r.kind === 'skonto' ? 'Early payment discount' : r.kind === 'reversal' ? 'Reversed' : r.method || 'Payment'}
                {r.note && r.kind !== 'reversal' ? <span className="muted"> · {r.note}</span> : null}
              </td>
              <td style={{ textAlign: 'right' }}>{money(r.amount_cents, inv.currency)}</td>
              <td style={{ width: 30 }}>
                {r.kind === 'payment' && !reverted.has(r.id) && inv.status !== 'void' && (
                  <button
                    className="icon-btn"
                    title="Reverse payment"
                    aria-label="Reverse payment"
                    onClick={async () => confirmAsk('Reverse this payment? The invoice will become open again, and the payment will remain in the audit log.') && onChanged(await act(() => api.post<any>(`/api/invoices/${inv.id}/payments/${r.id}/revert`, {}), 'Payment reversed'))}
                  >
                    ↺
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {inv.status === 'sent' && inv.open_cents > 0 && <p className="small">Outstanding: {money(inv.open_cents, inv.currency)}</p>}
    </div>
  );
}

// --- legal fields ---------------------------------------------------------------------------------------------------------------------------------

export function LegalFields({ inv, set, frozen, settings }: { inv: any; set: (patch: any) => void; frozen: boolean; settings: any }) {
  const modes: any[] = settings?.tax_modes ?? [];
  const mode = modes.find((m) => m.key === inv.tax_mode);
  const [vat, setVat] = useState<any>(null);
  const isInvoice = inv.kind === 'invoice';
  const candidates: any[] = inv.deduction_candidates ?? [];
  const checkVat = async () => {
    const r = await act(() => api.post<any>('/api/invoices/vat-check', { vat_id: inv.buyer_vat_id }));
    if (r) setVat(r);
  };
  return (
    <div className="card" style={{ marginTop: 12 }} data-tour="invoice-legal">
      <h3 style={{ marginBottom: 8 }}>Invoice details</h3>
      <fieldset disabled={frozen} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      {isInvoice && (
        <Field label="Art">
          <Select value={inv.inv_type ?? 'standard'} onChange={(v) => set({ inv_type: v, ...(v !== 'final' ? { deduct_ids: [] } : {}) })} options={[['standard', "Invoice"], ['partial', "Partial invoice"], ['final', "Final invoice (deducts partial invoices)"]]} />
        </Field>
      )}
      {inv.inv_type === 'final' && !frozen && (
        <Field label="Deduct partial invoices" hint="Only finalized partial invoices for this customer that have not already been deducted from a final invoice.">
          {candidates.length ? (
            candidates.map((c) => (
              <Check
                key={c.id}
                checked={(inv.deduct_ids ?? []).includes(c.id)}
                onChange={(on) => set({ deduct_ids: on ? [...(inv.deduct_ids ?? []), c.id] : (inv.deduct_ids ?? []).filter((x: string) => x !== c.id) })}
                label={`${c.number} dated ${d(c.issued_at)} · ${money(c.total_cents, c.currency)}`}
              />
            ))
          ) : (
            <span className="muted">No deductible partial invoices found.</span>
          )}
        </Field>
      )}
      {inv.inv_type === 'final' && frozen && (inv.deductions ?? []).length > 0 && (
        <p className="small">
          Deducted: {(inv.deductions as any[]).map((x) => `${x.number} (${money(x.total_cents, inv.currency)})`).join(', ')} · remaining balance {money(inv.total_cents - inv.deducted_cents, inv.currency)}
        </p>
      )}
      <div className="grid2">
        <Field label="Service date">
          <Input type="date" value={ymd(inv.supply_from)} onChange={(v) => set({ supply_from: v })} disabled={frozen} />
        </Field>
        <Field label="… through (service period, optional)">
          <Input type="date" value={ymd(inv.supply_to)} onChange={(v) => set({ supply_to: v })} disabled={frozen} />
        </Field>
      </div>
      {!frozen && !inv.supply_from && <p className="muted small">If omitted, the invoice date is used as the service date and shown on the invoice.</p>}
      {inv.kind === 'credit_note' ? (
        <p className="small" data-tour="invoice-taxmode">
          Tax treatment: <strong>{mode?.label ?? 'Standard taxation'}</strong> — copied from the invoice; a credit note cannot change it.
          {inv.tax_note ? <span className="muted"> {inv.tax_note}</span> : null}
        </p>
      ) : (
        <>
          <Field label="Tax treatment" tour="invoice-taxmode">
            <Select
              value={inv.tax_mode ?? 'standard'}
              onChange={(v) => {
                const m = modes.find((x) => x.key === v);
                set({ tax_mode: v, tax_note: m?.note ?? '', ...(v !== 'standard' ? { items: inv.items.map((x: any) => ({ ...x, tax_rate: 0 })) } : {}) });
              }}
              options={modes.map((m) => [m.key, m.label] as [string, string])}
            />
          </Field>
          {(inv.tax_mode ?? 'standard') !== 'standard' && (
            <Field label="Required text on the invoice" hint={mode?.needs_buyer_vat ? 'Required, along with your VAT ID and the customer’s VAT ID.' : 'Required for this invoice to be valid.'}>
              <Textarea value={inv.tax_note} onChange={(v) => set({ tax_note: v })} disabled={frozen} />
            </Field>
          )}
        </>
      )}
      <div className="grid2">
        <Field label="Customer VAT ID" hint={mode?.needs_buyer_vat ? 'Required for this tax treatment' : undefined}>
          <div style={{ display: 'flex', gap: 6 }}>
            <Input value={inv.buyer_vat_id} onChange={(v) => set({ buyer_vat_id: v })} disabled={frozen} placeholder="DE123456789" />
            {!frozen && inv.buyer_vat_id && (
              <button className="btn small secondary" type="button" onClick={checkVat}>
                Check
              </button>
            )}
          </div>
        </Field>
        <Field label="Leitweg-ID (public sector, B2G)" hint="Required for XRechnung invoices to public-sector customers">
          <Input value={inv.leitweg_id} onChange={(v) => set({ leitweg_id: v })} disabled={frozen} placeholder="04011000-1234512345-35" />
        </Field>
        <Field label="Customer reference / purchase order number">
          <Input value={inv.buyer_ref} onChange={(v) => set({ buyer_ref: v })} disabled={frozen} />
        </Field>
        {isInvoice && (
          <Field label="Early payment discount (percent / days)">
            <div style={{ display: 'flex', gap: 6 }}>
              <Input value={inv.skonto_percent ?? ''} onChange={(v) => set({ skonto_percent: v === '' ? null : Number(v.replace(',', '.')), skonto_days: v === '' ? null : inv.skonto_days ?? 10 })} disabled={frozen} placeholder="2" />
              <Input value={inv.skonto_days ?? ''} onChange={(v) => set({ skonto_days: v === '' ? null : Number(v) })} disabled={frozen} placeholder="10 days" />
            </div>
          </Field>
        )}
      </div>
      {vat && (
        <p className="small" style={{ margin: '0 0 8px' }}>
          {vat.format_ok ? (
            <>
              <Badge tone="green">Format valid</Badge> {vat.vat_id}
              {vat.vies?.checked ? (
                <>
                  {' '}
                  · VIES: {vat.vies.valid ? <Badge tone="green">Valid{vat.vies.name ? ` — ${vat.vies.name}` : ''}</Badge> : <Badge tone="red">Invalid</Badge>}
                </>
              ) : vat.vies_enabled ? (
                <span className="muted"> · VIES is unavailable</span>
              ) : (
                <span className="muted"> · Enable VIES checks under Settings → Invoices</span>
              )}
            </>
          ) : (
            <>
              <Badge tone="red">invalid</Badge> {vat.reason}
            </>
          )}
        </p>
      )}
      </fieldset>
    </div>
  );
}

// --- downloads and the e-invoice ----------------------------------------------------------------------------------------------------------------------

export function DocsBox({ inv }: { inv: any }) {
  const [check, setCheck] = useState<any>(null);
  const isQuote = inv.kind === 'estimate';
  const base = `/api/invoices/${inv.id}`;
  const open = async (syntax: 'cii' | 'ubl') => {
    const r = await act(() => api.get<any>(`${base}/einvoice/check?syntax=${syntax}`));
    if (r) setCheck(r);
  };
  return (
    <div className="stripe-box" data-tour="invoice-docs">
      <strong>
        <Icon name="download" /> Documents
      </strong>
      <div className="actions" style={{ marginTop: 8 }}>
        <a className="btn small secondary" href={`${base}/pdf?download=1&locationId=${loc()}`} target="_blank" rel="noreferrer">
          PDF
        </a>
        {!isQuote && inv.locked && (
          <>
          <a className="btn small secondary" href={`${base}/xrechnung?download=1&syntax=cii&locationId=${loc()}`} title="UN/CEFACT CII, used by ZUGFeRD and Factur-X">
              XRechnung (CII)
            </a>
            <a className="btn small secondary" href={`${base}/xrechnung?download=1&syntax=ubl&locationId=${loc()}`} title="UBL 2.1">
              XRechnung (UBL)
            </a>
          <a className="btn small secondary" href={`${base}/zugferd?download=1&locationId=${loc()}`} title="ZUGFeRD 2.3 / Factur-X PDF with embedded e-invoice (EN 16931)">
              ZUGFeRD-PDF
            </a>
          </>
        )}
        {!isQuote && (
          <button className="btn small ghost" onClick={() => open('cii')}>
            Validate e-invoice
          </button>
        )}
      </div>
      {!isQuote && !inv.locked && <p className="muted small">XRechnung and ZUGFeRD are available after the invoice is finalized.</p>}
      {(inv.archive ?? []).length > 0 && (
        <p className="small muted" style={{ marginBottom: 0 }}>
          Archived (immutable; retained until {d(inv.archive[0].retention_until)}):{' '}
          {(inv.archive as any[]).map((a) => (
            <a key={a.id} href={`${base}/documents/${a.id}/download?locationId=${loc()}`} title={`SHA-256 ${a.sha256}`} style={{ marginRight: 8 }}>
              {a.kind === 'pdf' ? 'PDF' : a.kind === 'zugferd' ? 'ZUGFeRD' : a.kind === 'xrechnung-ubl' ? 'UBL' : 'CII'} {d(a.created_at)}
            </a>
          ))}
        </p>
      )}
      {check && (
        <Modal title="Validate e-invoice" onClose={() => setCheck(null)}>
          {check.ready ? (
            <p>
              <Badge tone="green">Ready</Badge> All required information is present, and the EN 16931 / XRechnung 3.0 rules pass this built-in check.
            </p>
          ) : (
            <p>
              <Badge tone="yellow">Not ready</Badge> {check.final ? '' : 'The draft must be finalized first. This preview shows what would still be missing.'}
            </p>
          )}
          {check.problems.length > 0 && (
            <>
              <strong>Missing information:</strong>
              <ul>
                {check.problems.map((p: string) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </>
          )}
          {check.errors.length > 0 && (
            <>
              <strong>Validation errors:</strong>
              <ul>
                {check.errors.map((e: any) => (
                  <li key={e.rule + e.message}>
                    <code>{e.rule}</code> {e.message}
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="muted small">This check covers key rules (required fields, totals, tax breakdowns, and codes). It does not replace the official KoSIT validator before your first production submission.</p>
        </Modal>
      )}
    </div>
  );
}

export function AuditBox({ inv }: { inv: any }) {
  const [open, setOpen] = useState(false);
  const log = useLoad(() => (open ? api.get<any[]>(`/api/invoices/${inv.id}/audit`) : Promise.resolve([] as any[])), [inv.id, open, inv.updated_at, inv.status]);
  return (
    <div className="stripe-box">
      <a
        href="#"
        onClick={(e) => {
          e.preventDefault();
          setOpen(!open);
        }}
      >
        <strong>{open ? '▾' : '▸'} Log</strong>
      </a>
      {open && (
        <table className="t" style={{ marginTop: 6 }}>
          <tbody>
            {(log.data ?? []).map((a: any) => (
              <tr key={a.id}>
                <td className="muted small" style={{ whiteSpace: 'nowrap' }}>
                  {d(a.at)}
                </td>
                <td>
                  <span className="small">{ACTIONS[a.action] ?? a.action}</span>
                  {a.detail && <div className="muted small">{a.detail}</div>}
                </td>
                <td className="muted small">{a.actor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

const ACTIONS: Record<string, string> = {
  'invoice.created': 'Created',
  'invoice.created_from_quote': 'Created from quote',
  'invoice.finalised': 'Finalized',
  'invoice.adopted': 'Finalized (adopted later)',
  'invoice.migrated': 'Finalized during update',
  'invoice.sent': 'Sent',
  'invoice.send_failed': 'Sending failed',
  'invoice.amended': 'Updated',
  'invoice.cancelled': 'Cancelled',
  'credit_note.created': 'Credit note created',
  'payment.recorded': 'Partial payment',
  'payment.completed': 'Paid',
  'payment.reverted': 'Payment reversed',
  'payment.mismatch': 'Payment discrepancy',
  'einvoice.generated': 'XRechnung generated and archived',
  'einvoice.attach_skipped': 'XRechnung not attached',
  'draft.deleted': 'Draft deleted',
  'draft.discarded': "Draft discarded",
  'quote.converted': 'Converted to invoice',
  'quote.accepted': 'Accepted',
  'quote.discarded': 'Discarded',
};

// --- list helpers ------------------------------------------------------------------------------------------------------------------------------------------

export const numberLabel = (i: any) => (i.number ? i.number : 'Draft');

export function StateBadge({ i }: { i: any }) {
  // Shown in the invoice list and editor: translated with them (invoices catalog; STATE_LABEL's texts are its message ids).
  const t = useT('invoices');
  // a credit note is not "open" – it is final (its effect is the counter-booking)
  const [text, tone] = i.kind === 'credit_note' && i.state === 'open' ? (['festgeschrieben', 'blue'] as const) : (STATE_LABEL[i.state] ?? [i.state, 'gray']);
  return <Badge tone={tone}>{t(text)}</Badge>;
}
