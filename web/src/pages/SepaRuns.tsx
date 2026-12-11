import { useEffect, useMemo, useState } from 'react';
import { api, dt, money } from '../api';
import { Badge, Check, Empty, Field, Input, Modal, Select, Spinner, Textarea, act, confirmAsk, useLoad } from '../ui';
import { Callout, Facts, Item, Panel, euroText, openAuthed, parseEuro } from './CreatorKit';

/**
 * The run builder (open invoices → preview with groups and totals → draft run with pre-notification), the history with
 * submit / download / paid / return, and the transfer files (supplier invoices of the accounting, manual payout list).
 */

export const ymdDe = (s?: string | null) => {
  if (!s) return '–';
  const [year, month, day] = s.slice(0, 10).split('-');
  return `${month}/${day}/${year}`;
};
export const SeqBadge = ({ seq, label }: { seq?: string | null; label?: string }) => (seq ? <Badge tone={seq === 'FRST' ? 'blue' : seq === 'FNAL' ? 'purple' : 'gray'}>{label ? `${seq} · ${label}` : seq}</Badge> : null);
const RUN_TONE: Record<string, 'gray' | 'green' | 'red' | 'blue' | 'yellow'> = { draft: 'yellow', submitted: 'blue', closed: 'green', cancelled: 'gray' };
const ITEM_TONE: Record<string, 'gray' | 'green' | 'red' | 'blue' | 'yellow'> = { draft: 'yellow', submitted: 'blue', paid: 'green', returned: 'red', dropped: 'gray' };
const download = (run: any) => openAuthed(`/api/sepa/runs/${run.id}/xml`, `SEPA-${run.kind === 'debit' ? 'Direct-debit' : 'Transfer'}-${run.exec_date}.xml`);

// --- run builder -------------------------------------------------------------------------------------------------------------

export function CollectTab({ onCreated }: { onCreated: (runId: string) => void }) {
  const { data } = useLoad(() => api.get('/api/sepa/candidates'), []);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [date, setDate] = useState('');
  const [notify, setNotify] = useState(true);
  const [preview, setPreview] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!data) return;
    setDate((d) => d || data.earliest);
    setPicked(new Set(data.items.filter((c: any) => c.ok).map((c: any) => c.invoice_id)));
  }, [data]);
  const ids = useMemo(() => [...picked], [picked]);
  useEffect(() => {
    if (!date || !ids.length) return setPreview(null);
    const t = setTimeout(() => api.post('/api/sepa/runs/preview', { invoice_ids: ids, collection_date: date }).then(setPreview).catch(() => setPreview(null)), 250);
    return () => clearTimeout(t);
  }, [ids, date]);
  if (!data) return <Spinner />;
  const toggle = (id: string, on: boolean) => setPicked((s) => {
    const n = new Set(s);
    if (on) n.add(id);
    else n.delete(id);
    return n;
  });
  const ok = data.items.filter((c: any) => c.ok);
  const create = async () => {
    setBusy(true);
    const r = await act(() => api.post('/api/sepa/runs', { invoice_ids: ids, collection_date: date, notify }), notify ? 'Run created; pre-notifications sent' : 'Run created');
    setBusy(false);
    if (r) onCreated(r.id);
  };
  return (
    <div className="cr-panels">
      <Panel
        title="Open invoices with a mandate"
        sub={`Posted, unpaid invoices in euros for contacts with an active mandate. Pre-notification is sent ${data.prenotify_days} ${data.prenotify_days === 1 ? 'day' : 'days'} in advance.`}
        tour="sepa-collect"
        actions={
          ok.length > 0 && (
            <button className="btn secondary" onClick={() => setPicked(picked.size === ok.length ? new Set() : new Set(ok.map((c: any) => c.invoice_id)))}>
              {picked.size === ok.length ? 'Select none' : "Select all"}
            </button>
          )
        }
      >
        {!data.items.length ? (
          <Empty>No invoices are eligible for collection. Invoices appear here once posted and unpaid when the contact has an active mandate.</Empty>
        ) : (
          <div className="cr-list">
            {data.items.map((c: any) => (
              <Item key={c.invoice_id} tone={c.ok ? undefined : 'warn'} side={<><SeqBadge seq={c.seq} /> <strong>{money(c.open_cents)}</strong></>}>
                {c.ok ? (
                  <Check checked={picked.has(c.invoice_id)} onChange={(v) => toggle(c.invoice_id, v)} label={<><strong>{c.number}</strong> · {c.contact_name}</>} />
                ) : (
                  <span>
                    <strong>{c.number}</strong> · {c.contact_name}
                  </span>
                )}
                <div className="cr-sub">
                  Mandate {c.mandate_ref} · {c.iban_masked}
                  {c.due_at && ` · due ${ymdDe(c.due_at)}`}
                  {!c.ok && <span className="sepa-warn"> · {c.problems.join(', ')}</span>}
                </div>
              </Item>
            ))}
          </div>
        )}
      </Panel>
      <Panel title="Preview" sub="Each direct debit scheme and sequence type gets its own block in the file." tour="sepa-preview">
        <Field label="Due date (collection date)" hint={`Earliest: ${ymdDe(data.earliest)} – one bank business day (TARGET2)`} tour="sepa-date">
          <Input type="date" value={date} min={data.earliest} onChange={setDate} />
        </Field>
        {preview && (
          <>
            <table className="sepa-table">
              <thead>
                <tr>
                  <th>Block</th>
                  <th className="num">Count</th>
                  <th className="num">Total</th>
                </tr>
              </thead>
              <tbody>
                {preview.groups.map((g: any) => (
                  <tr key={`${g.scheme}${g.seq}`}>
                    <td>
                      {g.scheme} · <SeqBadge seq={g.seq} label={g.seq_label} />
                    </td>
                    <td className="num">{g.count}</td>
                    <td className="num">{money(g.total_cents)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td className="num">{preview.count}</td>
                  <td className="num">{money(preview.total_cents)}</td>
                </tr>
              </tfoot>
            </table>
            {preview.errors.length > 0 && <Callout tone="bad">{preview.errors.join(' · ')}</Callout>}
            {preview.warnings.length > 0 && <Callout tone="warn">{preview.warnings.join(' · ')}</Callout>}
          </>
        )}
        <Check checked={notify} onChange={setNotify} label="Send the pre-notification by email now (turn off if you notify separately, for example on the invoice)" />
        <button className="btn sepa-wide" onClick={create} disabled={busy || !preview?.ok} data-tour="sepa-create">
          Create run{notify ? ' & send pre-notification' : ''}
        </button>
        <p className="muted small">Submission happens in the next step. That creates the pain.008 file for you to upload to online banking.</p>
      </Panel>
    </div>
  );
}

// --- history and run detail ------------------------------------------------------------------------------------------------------

function ReturnDialog({ item, onClose, onDone }: { item: any; onClose: () => void; onDone: () => void }) {
  const { data } = useLoad(() => api.get('/api/sepa/settings'), []);
  const [code, setCode] = useState('AM04');
  const [fee, setFee] = useState('');
  const [feeInvoice, setFeeInvoice] = useState(true);
  const [note, setNote] = useState('');
  useEffect(() => {
    if (data?.settings.return_fee_cents) setFee(euroText(data.settings.return_fee_cents));
  }, [data]);
  const codes: [string, string][] = Object.entries<any>(data?.return_codes ?? {}).map(([k, v]) => [k, `${k} – ${v.label}`]);
  const effect = data?.return_codes?.[code]?.mandate;
  const save = async () => {
    const cents = fee.trim() ? parseEuro(fee) : 0;
    if (cents === null) return act(() => Promise.reject(new Error('Fee: enter an amount such as 3.50')));
    if (await act(() => api.post(`/api/sepa/items/${item.id}/return`, { code, fee_cents: cents, fee_invoice: cents > 0 && feeInvoice, note }), 'Payment return recorded; the invoice is open again')) onDone();
  };
  return (
    <Modal
      title={`Payment return ${item.invoice_number || item.end_to_end}`}
      onClose={onClose}
      footer={
        <button className="btn danger" onClick={save} data-tour="sepa-return-save">
          Record payment return
        </button>
      }
    >
      <p className="cr-hint">The payment of {money(item.amount_cents)} will be reversed. The invoice will be open again and can be collected or reminded again.</p>
      <Field label="Return reason (from the bank)">
        <Select value={code} onChange={setCode} options={codes} />
      </Field>
      {effect && <Callout tone="warn">{effect === 'revoke' ? 'This reason revokes the mandate. A new mandate is required for future collections.' : 'This reason suspends the mandate until you verify the details and reactivate it.'}</Callout>}
      <div className="row">
        <Field label="Bank fee (€)" hint="Optional">
          <Input value={fee} onChange={setFee} placeholder="0.00" inputMode="decimal" />
        </Field>
      </div>
      <Check checked={feeInvoice} onChange={setFeeInvoice} label="Create an invoice draft for this fee" />
      <Field label="Note">
        <Textarea value={note} onChange={setNote} rows={2} />
      </Field>
    </Modal>
  );
}

function RunDialog({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { data: r, reload } = useLoad(() => api.get(`/api/sepa/runs/${id}`), [id]);
  const [ret, setRet] = useState<any>(null);
  if (!r)
    return (
      <Modal title="SEPA run" onClose={onClose}>
        <Spinner />
      </Modal>
    );
  const after = () => (reload(), onChanged());
  const run = async (fn: () => Promise<any>, ok: string) => {
    const res = await act(fn, ok);
    if (res) after();
    return res;
  };
  const debit = r.kind === 'debit';
  // One dialog at a time: Esc or ✕ on the return dialog leads back to the run, not out of both.
  if (ret) return <ReturnDialog item={ret} onClose={() => setRet(null)} onDone={() => (setRet(null), after())} />;
  const submit = async () => {
    const res = await run(() => api.post(`/api/sepa/runs/${id}/submit`), 'Submitted; the file is ready');
    if (res) {
      if (res.dropped?.length) window.alert(`Not included in the file:\n${res.dropped.join('\n')}`);
      void download(res);
    }
  };
  const cancel = () => {
    const reason = window.prompt(r.status === 'draft' ? 'Discard run – reason (optional):' : 'Withdraw run (for example, “The bank rejected the file”):', '');
    if (reason !== null) void run(() => api.post(`/api/sepa/runs/${id}/cancel`, { reason }), r.status === 'draft' ? 'Run discarded' : 'Run withdrawn');
  };
  const failed = r.items.filter((x: any) => x.notify_status === 'failed' && x.status === 'draft').length;
  const open = r.counts?.submitted ?? 0;
  return (
    <Modal
      title={`${r.kind_label} ${ymdDe(r.exec_date)}`}
      wide
      onClose={onClose}
      footer={
        <>
          {r.status === 'draft' && (
            <button className="btn" onClick={submit} data-tour="sepa-submit">
              Submit & create file
            </button>
          )}
          {r.has_xml && (
            <button className="btn secondary" onClick={() => download(r)} data-tour="sepa-download">
              Download XML
            </button>
          )}
          {r.status === 'submitted' && open > 0 && (
            <button className="btn secondary" onClick={() => confirmAsk(`Mark all ${open} submitted items as paid?`) && run(() => api.post(`/api/sepa/runs/${id}/paid`), 'Marked all as paid')}>
              Mark all as paid
            </button>
          )}
          {r.status === 'draft' && failed > 0 && (
            <button className="btn secondary" onClick={() => run(() => api.post(`/api/sepa/runs/${id}/notify`), 'Pre-notification sent again')}>
              Resend pre-notification
            </button>
          )}
          {(r.status === 'draft' || (r.status === 'submitted' && !r.counts?.paid && !r.counts?.returned)) && (
            <button className="btn danger" onClick={cancel}>
              {r.status === 'draft' ? "Discard" : 'Withdraw'}
            </button>
          )}
        </>
      }
    >
      <Facts
        rows={[
          ['Status', <Badge key="s" tone={RUN_TONE[r.status] ?? 'gray'}>{r.status_label}</Badge>],
          [debit ? "Due date" : 'Execution date', ymdDe(r.exec_date)],
          ['Items', `${r.tx_count} · ${money(r.total_cents)}`],
          ['Message (MsgId)', r.msg_id],
          ['Submitted', r.submitted_at ? dt(r.submitted_at) : 'Not yet'],
          ["File", r.xml_sha256 ? `${debit ? 'pain.008.001.08' : 'pain.001.001.09'} · SHA-256 ${r.xml_sha256.slice(0, 16)}…` : ''],
          ["Note", r.note],
        ]}
      />
      {r.status === 'draft' && <Callout>The pre-notification was sent. Submit the run at least one bank business day before the due date to create the file for online banking.</Callout>}
      <div className="sepa-scroll">
        <table className="sepa-table">
          <thead>
            <tr>
              <th>{debit ? "Invoice" : 'Recipient'}</th>
              <th className="num">Amount</th>
              {debit && <th>Sequence</th>}
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {r.items.map((x: any) => (
              <tr key={x.id}>
                <td>
                  <strong>{debit ? x.invoice_number || x.end_to_end : x.name}</strong>
                  <div className="muted small">
                    {debit ? `${x.name} · ${x.mandate_ref}` : `${x.iban_masked} · ${x.remittance}`}
                    {debit && x.notify_status === 'failed' && <span className="sepa-warn"> · Pre-notification failed: {x.notify_error}</span>}
                    {debit && x.notify_status === 'manual' && ' · Pre-notification delivered separately'}
                    {x.return_code && ` · ${x.return_code} ${x.return_label}`}
                    {x.status === 'dropped' && x.return_note && ` · ${x.return_note}`}
                  </div>
                </td>
                <td className="num">{money(x.amount_cents)}</td>
                {debit && <td>{x.seq}</td>}
                <td>
                  <Badge tone={ITEM_TONE[x.status] ?? 'gray'}>{x.status_label}</Badge>
                </td>
                <td>
                  <div className="sepa-actions">
                    {x.status === 'submitted' && (
                      <button className="btn secondary small" onClick={() => run(() => api.post(`/api/sepa/items/${x.id}/paid`), debit ? 'Marked as paid' : 'Marked as executed')}>
                        {debit ? "Paid" : 'Executed'}
                      </button>
                    )}
                    {debit && (x.status === 'submitted' || x.status === 'paid') && (
                      <button className="btn secondary small" onClick={() => setRet(x)}>
                        Record return
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}

export function RunsTab({ open, setOpen, onChanged }: { open: string; setOpen: (id: string) => void; onChanged: () => void }) {
  const [kind, setKind] = useState('');
  const list = useLoad(() => api.get(`/api/sepa/runs${kind ? `?kind=${kind}` : ''}`), [kind]);
  return (
    <Panel wide title="Runs" sub="Each run creates a bank file. Record paid and returned direct debits here; the invoice updates automatically." tour="sepa-runs" actions={<Select value={kind} onChange={setKind} options={[['', "All"], ['debit', 'Direct debits'], ['transfer', 'Transfers']]} />}>
      {!list.data ? (
        <Spinner />
      ) : !list.data.length ? (
        <Empty>No runs yet.</Empty>
      ) : (
        <div className="cr-list">
          {list.data.map((r: any) => (
            <Item key={r.id} onClick={() => setOpen(r.id)} side={<><strong>{money(r.total_cents)}</strong> <Badge tone={RUN_TONE[r.status] ?? 'gray'}>{r.status_label}</Badge></>}>
              <strong>
                {r.kind_label} {ymdDe(r.exec_date)}
              </strong>{' '}
              <span className="muted small">{r.tx_count} items</span>
              <div className="cr-sub">
                created {dt(r.created_at)}
                {r.submitted_at && ` · submitted ${dt(r.submitted_at)}`}
                {r.note && ` · ${r.note}`}
              </div>
            </Item>
          ))}
        </div>
      )}
      {open && <RunDialog id={open} onClose={() => setOpen('')} onChanged={() => (list.reload(), onChanged())} />}
    </Panel>
  );
}

// --- transfers ---------------------------------------------------------------------------------------------------------------------

type Line = { name: string; iban: string; bic: string; amount: string; reference: string };
const emptyLine = (): Line => ({ name: '', iban: '', bic: '', amount: '', reference: '' });

export function TransfersTab() {
  const { data, reload } = useLoad(() => api.get('/api/sepa/payables'), []);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [lines, setLines] = useState<Line[]>([]);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  if (!data) return <Spinner />;
  const items: any[] = data.items;
  const fromBills = items.filter((p) => picked.has(p.receipt_id)).reduce((n, p) => n + p.amount_cents, 0);
  const fromLines = lines.reduce((n, l) => n + (parseEuro(l.amount) ?? 0), 0);
  const setLine = (i: number, k: keyof Line) => (v: string) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const create = async () => {
    const bad = lines.findIndex((l) => parseEuro(l.amount) === null);
    if (bad >= 0) return act(() => Promise.reject(new Error(`Line ${bad + 1}: enter an amount such as 120.00`)));
    const r = await act(() => api.post('/api/sepa/transfers', { execution_date: date, receipt_ids: [...picked], lines: lines.map((l) => ({ name: l.name, iban: l.iban, bic: l.bic, amount_cents: parseEuro(l.amount), reference: l.reference })) }), 'Transfer file created');
    if (r) {
      void download(r);
      setPicked(new Set());
      setLines([]);
      reload();
    }
  };
  return (
    <div className="cr-panels">
      <Panel title="Open supplier invoices" sub={data.available ? 'Posted, unpaid receipts from accounting. A receipt is considered paid only after bank reconciliation finds the payment.' : 'Accounting is not available here; use the payout list.'} tour="sepa-transfers">
        {!items.length ? (
          <Empty>No open supplier invoices.</Empty>
        ) : (
          <div className="cr-list">
            {items.map((p) => (
              <Item key={p.receipt_id} tone={p.ok ? undefined : 'warn'} side={<strong>{money(p.amount_cents)}</strong>}>
                {p.ok ? (
                  <Check checked={picked.has(p.receipt_id)} onChange={(v) => setPicked((s) => { const n = new Set(s); if (v) n.add(p.receipt_id); else n.delete(p.receipt_id); return n; })} label={<><strong>{p.supplier || "Supplier"}</strong> · {p.invoice_no}</>} />
                ) : (
                  <span>
                    <strong>{p.supplier || "Supplier"}</strong> · {p.invoice_no}
                  </span>
                )}
                <div className="cr-sub">
                  {p.iban_masked || 'No IBAN'}
                  {p.due_date && ` · due ${ymdDe(p.due_date)}`}
                  {!p.ok && <span className="sepa-warn"> · {p.problems.join(', ')}</span>}
                </div>
              </Item>
            ))}
          </div>
        )}
      </Panel>
      <Panel title="Payout list" sub="Add other recipients manually, for example reimbursements or fees." actions={<button className="btn secondary" onClick={() => setLines((l) => [...l, emptyLine()])}>Add row</button>}>
        {!lines.length && <p className="muted">No rows.</p>}
        {lines.map((l, i) => (
          <div key={i} className="sepa-line">
            <div className="row">
              <Field label="Recipient">
                <Input value={l.name} onChange={setLine(i, 'name')} maxLength={70} />
              </Field>
              <Field label="Amount (€)">
                <Input value={l.amount} onChange={setLine(i, 'amount')} inputMode="decimal" placeholder="0.00" />
              </Field>
            </div>
            <div className="row">
              <Field label="IBAN">
                <Input value={l.iban} onChange={setLine(i, 'iban')} spellCheck={false} />
              </Field>
              <Field label="BIC (optional)">
                <Input value={l.bic} onChange={setLine(i, 'bic')} spellCheck={false} maxLength={11} />
              </Field>
            </div>
            <Field label="Payment reference">
              <Input value={l.reference} onChange={setLine(i, 'reference')} maxLength={140} />
            </Field>
            <button className="btn secondary small" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>
              Remove row
            </button>
          </div>
        ))}
      </Panel>
      <Panel title="Create file" sub="pain.001.001.09 from your own account (SEPA → Settings).">
        <Field label="Execution date">
          <Input type="date" value={date} onChange={setDate} />
        </Field>
        <Facts
          rows={[
            ['Receipts', `${picked.size} · ${money(fromBills)}`],
            ['Payout list', `${lines.length} · ${money(fromLines)}`],
            ['Total', <strong key="t">{money(fromBills + fromLines)}</strong>],
          ]}
        />
        <button className="btn sepa-wide" disabled={!picked.size && !lines.length} onClick={create} data-tour="sepa-transfer-create">
          Create transfer file
        </button>
      </Panel>
    </div>
  );
}
