import { useEffect, useState } from 'react';
import { api, d, money } from '../api';
import { Icon } from '../icons';
import { act, Badge, Check, CodeBox, confirmAsk, Empty, Field, Input, Modal, pressable, Select, Spinner, Tabs, Textarea, toast, useLoad } from '../ui';
import { FileButton, dlHref, germanDate, signedMoney, ymdLocal } from './boCommon';
import { SortableGrid } from '../sortable/Sortable';
import { BankSyncPanel } from './AccountingBankSync';

/** Accounting, second half: bank, reports, export and period lock, chart of accounts, settings. */

const thisYear = () => new Date().getFullYear();

// --- bank -------------------------------------------------------------------------------------------------------------------

const T_STATUS: Record<string, [string, 'gray' | 'green' | 'red' | 'blue' | 'yellow']> = { open: ["Open", 'blue'], matched: ['Suggested match', 'yellow'], booked: ["Booked", 'green'], ignored: ['Ignored', 'gray'] };

export function BankTab({ accounts, onChange }: { accounts: any[]; onChange: () => void }) {
  const [filter, setFilter] = useState('todo');
  const [q, setQ] = useState('');
  const [pick, setPick] = useState<any>();
  const [book, setBook] = useState<any>();
  const list = useLoad(() => api.get(`/api/accounting/bank/txns?status=${filter === 'all' ? '' : filter}${q ? `&q=${encodeURIComponent(q)}` : ''}`), [filter, q]);
  const rows: any[] = list.data?.txns ?? [];
  const refresh = () => (void list.reload(), onChange());
  const run = async (fn: () => Promise<unknown>, ok?: string) => (await act(fn, ok)) !== undefined && refresh();
  return (
    <>
      <BankSyncPanel onSynced={refresh} />
      <div className="row" style={{ alignItems: 'center', marginBottom: 10 }}>
        <FileButton
          label="Import bank statement"
          accept=".csv,.txt,.xml,text/csv,text/xml,application/xml"
          secondary={false}
          tour="acc-bank-import"
          onFile={async (f) => {
            const r = await api.post('/api/accounting/bank/import', { name: f.name, data: f.data });
            toast(`${r.added} new transactions, ${r.duplicates} already known, ${r.matched} matched${r.skipped ? `, ${r.skipped} skipped` : ''}`);
            refresh();
          }}
        />
        <button className="btn secondary" onClick={() => run(() => api.post('/api/accounting/bank/rematch'), 'Matches updated')}>
          <Icon name="refresh" /> Match again
        </button>
        <div className="tabs" style={{ margin: 0, border: 0 }} data-tour="acc-bank-filter">
          {[['todo', `To do${list.data ? ` (${list.data.todo})` : ''}`], ['booked', "Booked"], ['ignored', 'Ignored'], ['all', "All"]].map(([k, l]) => (
            <button key={k} className={k === filter ? 'on' : ''} onClick={() => setFilter(k)}>
              {l}
            </button>
          ))}
        </div>
        <div style={{ width: 200, marginLeft: 'auto' }}>
          <Input value={q} onChange={setQ} placeholder="Search …" />
        </div>
      </div>
      <p className="muted small">
        Transactions sync automatically through your connected bank, or upload a bank CSV export or CAMT.053 (XML) file here. Importing the same file twice does not create duplicates. Suggested matches are posted only after you confirm them, using the <strong>bank date</strong>.
      </p>
      {list.loading && !list.data ? (
        <Spinner />
      ) : rows.length ? (
        <div className="table-wrap" data-tour="acc-bank-list">
          <table className="t">
            <thead>
              <tr>
                <th>Date</th>
                <th>Counterparty and purpose</th>
                <th className="num">Amount</th>
                <th>Match</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{germanDate(t.booking_date)}</td>
                  <td>
                    <strong>{t.counterparty || '–'}</strong>
                    <div className="muted small" style={{ maxWidth: 420, overflow: 'hidden', textOverflow: 'ellipsis' }} title={t.purpose}>
                      {t.purpose}
                    </div>
                  </td>
                  <td className="num">{signedMoney(t.amount_cents)}</td>
                  <td>
                    <Badge tone={T_STATUS[t.status]?.[1]}>{T_STATUS[t.status]?.[0] ?? t.status}</Badge>
                    {t.match && (
                      <div className="small">
                    {t.match.kind === 'invoice' ? "Invoice" : 'Receipt'} <strong>{t.match.ref}</strong> {t.match.party ? `· ${t.match.party}` : ''}
                        <div className="muted">{t.match.partial ? 'Partial payment · ' : ''}{t.match.score} points</div>
                      </div>
                    )}
                  </td>
                  <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                    {['open', 'matched'].includes(t.status) && (
                      <>
                        {t.match && (
                          <button className="btn small" onClick={() => run(() => api.post(`/api/accounting/bank/txns/${t.id}/confirm`, {}), "Booked")}>
                            Confirm
                          </button>
                        )}{' '}
                        <button className="btn small secondary" onClick={() => setPick(t)}>
                          {t.match ? 'Different receipt' : 'Match'}
                        </button>{' '}
                        <button className="btn small secondary" onClick={() => setBook(t)}>
                          Book
                        </button>{' '}
                        <button className="btn small ghost" onClick={() => run(() => api.post(`/api/accounting/bank/txns/${t.id}/ignore`, {}))}>
                          Ignore
                        </button>
                      </>
                    )}
                    {t.status === 'ignored' && (
                      <button className="btn small secondary" onClick={() => run(() => api.post(`/api/accounting/bank/txns/${t.id}/reset`, {}))}>
                        Reset
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>{filter === 'todo' ? 'All done, or no bank statement has been imported yet.' : 'No transactions.'}</Empty>
      )}
      {pick && <PickModal txn={pick} onClose={() => setPick(undefined)} onDone={() => (setPick(undefined), refresh())} />}
      {book && <BookModal txn={book} accounts={accounts} onClose={() => setBook(undefined)} onDone={() => (setBook(undefined), refresh())} />}
    </>
  );
}

function PickModal({ txn, onClose, onDone }: { txn: any; onClose: () => void; onDone: () => void }) {
  const cands = useLoad(() => api.get(`/api/accounting/bank/candidates?direction=${txn.amount_cents > 0 ? 'in' : 'out'}`), []);
  const [q, setQ] = useState('');
  const list = ((cands.data ?? []) as any[]).filter((c) => !q || `${c.ref} ${c.party}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Modal title={txn.amount_cents > 0 ? 'Match invoice' : 'Match receipt'} onClose={onClose}>
      <p className="muted">
        {germanDate(txn.booking_date)} · {txn.counterparty} · <strong>{money(txn.amount_cents)}</strong>
      </p>
      <Input value={q} onChange={setQ} placeholder="Search by number or name" />
      <div style={{ maxHeight: 340, overflowY: 'auto', marginTop: 10 }}>
        {cands.loading ? (
          <Spinner />
        ) : list.length ? (
          <table className="t">
            <tbody>
              {list.map((c) => (
                <tr key={`${c.kind}-${c.id}`}>
                  <td>
                    <strong>{c.ref}</strong>
                    <div className="muted small">{c.party}</div>
                  </td>
                  <td className="num">{money(c.amount_cents)}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button className="btn small" onClick={async () => (await act(() => api.post(`/api/accounting/bank/txns/${txn.id}/confirm`, { kind: c.kind, id: c.id }), "Booked")) && onDone()}>
                      Match
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>No open {txn.amount_cents > 0 ? "invoices" : 'receipts'}.</Empty>
        )}
      </div>
    </Modal>
  );
}

function BookModal({ txn, accounts, onClose, onDone }: { txn: any; accounts: any[]; onClose: () => void; onDone: () => void }) {
  const codes = useLoad(() => api.get('/api/accounting/tax-codes'), []);
  const [account, setAccount] = useState('');
  const [tax, setTax] = useState('none');
  const [text, setText] = useState('');
  const name = accounts.find((a) => a.number === account)?.name;
  return (
    <Modal
      title="Post transaction directly"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>Cancel</button>
          <button className="btn" onClick={async () => (await act(() => api.post(`/api/accounting/bank/txns/${txn.id}/book`, { account, tax_code: tax, text }), "Booked")) && onDone()}>
            Book
          </button>
        </>
      }
    >
      <p className="muted">
        {germanDate(txn.booking_date)} · {txn.counterparty} · <strong>{money(txn.amount_cents)}</strong>
        <br />
        {txn.purpose}
      </p>
      <Field label={txn.amount_cents > 0 ? 'Income account / offset account' : 'Expense account / offset account'} hint={name}>
        <Input list="acc-accounts" value={account} onChange={setAccount} placeholder="e.g. 4970 for bank fees" />
      </Field>
      <Field label="Tax" hint="For sales and input tax codes, the bank amount is gross; tax is calculated separately.">
        <Select value={tax} onChange={setTax} options={(codes.data ?? [{ code: 'none', label: 'No tax' }]).map((c: any) => [c.code, c.label] as [string, string])} />
      </Field>
      <Field label="Entry description (optional)">
        <Input value={text} onChange={setText} />
      </Field>
    </Modal>
  );
}

// --- reports --------------------------------------------------------------------------------------------------------------

const REPORTS: [string, string][] = [
  ['euer', 'Income surplus statement'],
  ['ustva', 'VAT return (USt-VA)'],
  ['susa', 'Trial balance (SuSa)'],
  ['bwa', 'Management report (BWA)'],
  ['open', 'Open items'],
];

export function ReportsTab() {
  const [rep, setRep] = useState('euer');
  const [from, setFrom] = useState(`${thisYear()}-01-01`);
  const [to, setTo] = useState(`${thisYear()}-12-31`);
  return (
    <>
      <Tabs tabs={REPORTS} value={rep} onChange={setRep} />
      {['euer', 'susa', 'bwa'].includes(rep) && (
        <div className="row" style={{ alignItems: 'flex-end' }} data-tour="acc-range">
          <div style={{ width: 150 }}>
            <Field label="From">
              <Input type="date" value={from} onChange={setFrom} />
            </Field>
          </div>
          <div style={{ width: 150 }}>
            <Field label="Bis">
              <Input type="date" value={to} onChange={setTo} />
            </Field>
          </div>
        </div>
      )}
      {rep === 'euer' && <Euer from={from} to={to} />}
      {rep === 'ustva' && <Ustva />}
      {rep === 'susa' && <Susa from={from} to={to} />}
      {rep === 'bwa' && <Bwa from={from} to={to} />}
      {rep === 'open' && <OpenItems />}
      <p className="muted small">This report is for your tax advisor. It is not a tax return and is not submitted to the tax office.</p>
    </>
  );
}

function Euer({ from, to }: { from: string; to: string }) {
  const r = useLoad(() => api.get(`/api/accounting/reports/euer?from=${from}&to=${to}`), [from, to]);
  const x = r.data;
  if (!x) return r.error ? <p style={{ color: 'var(--red)' }}>{r.error}</p> : <Spinner />;
  const block = (title: string, b: any, extra: [string, number][]) => (
    <div className="card" style={{ marginBottom: 14 }}>
      <h2>{title}</h2>
      <table className="t">
        <tbody>
          {b.groups.map((g: any) => (
            <GroupRows key={g.group} label={g.label} cents={g.net_cents} accounts={g.accounts.map((a: any) => ({ ...a, cents: a.net_cents }))} />
          ))}
          {extra.filter(([, c]) => c).map(([l, c]) => (
            <tr key={l}>
              <td colSpan={2}>{l}</td>
              <td className="num">{money(c)}</td>
            </tr>
          ))}
          <tr className="total">
            <td colSpan={2}>
              <strong>Total {title.toLowerCase()}</strong>
            </td>
            <td className="num">
              <strong>{money(b.total_cents)}</strong>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
  return (
    <div data-tour="acc-euer">
      <p className="muted small">{x.method} · {x.vat_mode === 'small' ? 'Small business (no VAT)' : 'Standard VAT: output and input tax are treated as income or expenses'}</p>
      {block('Operating income', x.income, [['VAT collected', x.income.vat_collected_cents], ['VAT refunded', x.income.vat_refunded_cents]])}
      {block('Operating expenses', x.expenses, [['Input VAT paid', x.expenses.vat_paid_cents], ['VAT paid to the tax office', x.expenses.vat_to_tax_office_cents]])}
      <SortableGrid id="accounting-more.stats" className="stats">
        <div className="card stat">
          <div className="muted">Profit / loss</div>
          <div className="stat-value">{signedMoney(x.profit_cents)}</div>
          <div className="muted small">excluding tax items {money(x.profit_net_cents)}</div>
        </div>
        <div className="card stat">
          <div className="muted">Asset purchases (net)</div>
          <div className="stat-value">{money(x.investments_cents)}</div>
          <div className="muted small">Depreciation is not planned</div>
        </div>
        <div className="card stat">
          <div className="muted">Owner withdrawals / contributions</div>
          <div className="stat-value">{money(x.private_withdrawals_cents)}</div>
          <div className="muted small">Contributions {money(x.private_deposits_cents)}</div>
        </div>
      </SortableGrid>
    </div>
  );
}

function GroupRows({ label, cents, accounts }: { label: string; cents: number; accounts: { account: string; name: string; cents: number }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <tr className="click" {...pressable(() => setOpen(!open))}>
        <td colSpan={2}>
          {open ? '▾' : '▸'} <strong>{label}</strong>
        </td>
        <td className="num">
          <strong>{money(cents)}</strong>
        </td>
      </tr>
      {open &&
        accounts.map((a) => (
          <tr key={a.account}>
            <td className="mono" style={{ paddingLeft: 28 }}>{a.account}</td>
            <td>{a.name}</td>
            <td className="num">{money(a.cents)}</td>
          </tr>
        ))}
    </>
  );
}

function Ustva() {
  const [kind, setKind] = useState('quarter');
  const [year, setYear] = useState(String(thisYear()));
  const [month, setMonth] = useState(String(new Date().getMonth() + 1).padStart(2, '0'));
  const [quarter, setQuarter] = useState(String(Math.floor(new Date().getMonth() / 3) + 1));
  const period = kind === 'month' ? `${year}-${month}` : kind === 'quarter' ? `${year}-Q${quarter}` : year;
  const r = useLoad(() => api.get(`/api/accounting/reports/ustva?period=${period}`), [period]);
  const x = r.data;
  return (
    <div data-tour="acc-ustva">
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <div style={{ width: 150 }}>
          <Field label="Period">
            <Select value={kind} onChange={setKind} options={[['month', 'Month'], ['quarter', "Quarter"], ['year', 'Year']]} />
          </Field>
        </div>
        <div style={{ width: 100 }}>
          <Field label="Year">
            <Input type="number" value={year} onChange={setYear} />
          </Field>
        </div>
        {kind === 'month' && (
          <div style={{ width: 150 }}>
            <Field label="Month">
              <Select value={month} onChange={setMonth} options={Array.from({ length: 12 }, (_, i) => [String(i + 1).padStart(2, '0'), new Date(2000, i, 1).toLocaleDateString('en-US', { month: 'long' })] as [string, string])} />
            </Field>
          </div>
        )}
        {kind === 'quarter' && (
          <div style={{ width: 120 }}>
            <Field label="Quarter">
            <Select value={quarter} onChange={setQuarter} options={['1', '2', '3', '4'].map((q) => [q, `Q${q}`] as [string, string])} />
            </Field>
          </div>
        )}
      </div>
      {!x ? (
        r.error ? <p style={{ color: 'var(--red)' }}>{r.error}</p> : <Spinner />
      ) : (
        <>
          <p className="muted small">{x.label} · {x.method}{x.small_business ? ' · Small business: no VAT prepayment return required' : ''}</p>
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Description</th>
                  <th className="num">Taxable amount</th>
                  <th className="num">Tax</th>
                </tr>
              </thead>
              <tbody>
                {x.lines.map((l: any) => (
                  <tr key={l.kz}>
                    <td className="mono">{l.kz}</td>
                    <td>{l.label}</td>
                    <td className="num">{l.base_cents === undefined ? '' : money(l.base_cents)}</td>
                    <td className="num">{l.tax_cents === undefined ? '' : money(l.tax_cents)}</td>
                  </tr>
                ))}
                <tr className="total">
                  <td />
                  <td>
                    <strong>Output VAT {money(x.output_tax_cents)} − input VAT {money(x.input_tax_cents)}</strong>
                  </td>
                  <td />
                  <td className="num">
                    <strong>{money(x.balance_cents)}</strong>
                    <div className="muted small">{x.balance_cents >= 0 ? 'VAT due (code 83)' : 'Refund (code 83)'}</div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="muted small">{x.note}</p>
        </>
      )}
    </div>
  );
}

function Susa({ from, to }: { from: string; to: string }) {
  const r = useLoad(() => api.get(`/api/accounting/reports/susa?from=${from}&to=${to}`), [from, to]);
  const x = r.data;
  if (!x) return r.error ? <p style={{ color: 'var(--red)' }}>{r.error}</p> : <Spinner />;
  if (!x.rows.length) return <Empty>No journal entries in this date range.</Empty>;
  return (
    <div className="table-wrap" data-tour="acc-susa">
      <table className="t">
        <thead>
          <tr>
            <th>Account</th>
            <th className="num">Opening balance</th>
            <th className="num">Debit</th>
            <th className="num">Credit</th>
            <th className="num">Balance</th>
          </tr>
        </thead>
        <tbody>
          {x.rows.map((a: any) => (
            <tr key={a.account}>
              <td>
                <span className="mono">{a.account}</span> {a.name}
              </td>
              <td className="num">{money(a.opening_cents)}</td>
              <td className="num">{money(a.debit_cents)}</td>
              <td className="num">{money(a.credit_cents)}</td>
              <td className="num">{money(a.closing_cents)}</td>
            </tr>
          ))}
          <tr className="total">
            <td>
              <strong>Total</strong>
            </td>
            <td className="num">{money(x.totals.opening_cents)}</td>
            <td className="num">
              <strong>{money(x.totals.debit_cents)}</strong>
            </td>
            <td className="num">
              <strong>{money(x.totals.credit_cents)}</strong>
            </td>
            <td className="num">{money(x.totals.closing_cents)}</td>
          </tr>
        </tbody>
      </table>
      <p className="muted small" style={{ padding: '0 12px' }}>Balances are positive for debits and negative for credits. Balance sheet accounts carry forward; income statement accounts start at zero each fiscal year.</p>
    </div>
  );
}

function Bwa({ from, to }: { from: string; to: string }) {
  const r = useLoad(() => api.get(`/api/accounting/reports/bwa?from=${from}&to=${to}`), [from, to]);
  const x = r.data;
  if (!x) return r.error ? <p style={{ color: 'var(--red)' }}>{r.error}</p> : <Spinner />;
  const t = x.totals;
  return (
    <div className="card" data-tour="acc-bwa">
      <table className="t">
        <tbody>
          {x.groups.map((g: any) => (
            <GroupRows key={g.group} label={g.label} cents={g.type === 'expense' ? -g.cents : g.cents} accounts={g.accounts.map((a: any) => ({ ...a, cents: g.type === 'expense' ? -a.cents : a.cents }))} />
          ))}
          <tr className="total">
            <td colSpan={2}>
              <strong>Rohertrag</strong>
            </td>
            <td className="num">{money(t.gross_profit_cents)}</td>
          </tr>
          <tr className="total">
            <td colSpan={2}>
              <strong>Betriebsergebnis</strong>
            </td>
            <td className="num">
              <strong>{signedMoney(t.result_cents)}</strong>
            </td>
          </tr>
        </tbody>
      </table>
      <p className="muted small">Expenses are shown as negative amounts. This is a basic management report by account group, not an industry-specific report.</p>
    </div>
  );
}

function OpenItems() {
  const [type, setType] = useState('receivable');
  const [asof, setAsof] = useState(ymdLocal());
  const r = useLoad(() => api.get(`/api/accounting/reports/open-items?type=${type}&asof=${asof}`), [type, asof]);
  const x = r.data;
  return (
    <div data-tour="acc-open-items">
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <div style={{ width: 200 }}>
          <Field label="Type">
            <Select value={type} onChange={setType} options={[['receivable', 'Receivables (customers)'], ['payable', 'Payables (suppliers)']]} />
          </Field>
        </div>
        <div style={{ width: 150 }}>
          <Field label="As of">
            <Input type="date" value={asof} onChange={setAsof} />
          </Field>
        </div>
      </div>
      {!x ? (
        r.error ? <p style={{ color: 'var(--red)' }}>{r.error}</p> : <Spinner />
      ) : x.items.length ? (
        <>
          <SortableGrid id="accounting-more.stats-2" className="stats">
            <div className="card stat"><div className="muted">Total outstanding</div><div className="stat-value">{money(x.total_cents)}</div></div>
            <div className="card stat"><div className="muted">Not yet due</div><div className="stat-value">{money(x.aging.current_cents)}</div></div>
            <div className="card stat"><div className="muted">1–30 days overdue</div><div className="stat-value">{money(x.aging.d1_30_cents)}</div></div>
            <div className="card stat"><div className="muted">Over 30 days</div><div className="stat-value">{money(x.aging.d31_60_cents + x.aging.d61_plus_cents)}</div></div>
          </SortableGrid>
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr>
                  <th>Document</th>
                  <th>{type === 'receivable' ? "Customer" : "Supplier"}</th>
                  <th>Date</th>
                  <th>Due</th>
                  <th className="num">Open</th>
                  <th className="num">Overdue</th>
                </tr>
              </thead>
              <tbody>
                {x.items.map((i: any) => (
                  <tr key={`${i.account}-${i.doc_ref}`}>
                    <td>{i.doc_ref || '–'}</td>
                    <td>{i.party || '–'}</td>
                    <td>{germanDate(i.date)}</td>
                    <td>{germanDate(i.due_date)}</td>
                    <td className="num">{money(i.open_cents)}</td>
                    <td className="num">{i.overdue_days ? <Badge tone="red">{i.overdue_days} days</Badge> : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <Empty>No open items.</Empty>
      )}
    </div>
  );
}

// --- export and period lock ------------------------------------------------------------------------------------------------

export function ExportTab({ st, onChange }: { st: any; onChange: () => void }) {
  const [from, setFrom] = useState(`${thisYear()}-01-01`);
  const [to, setTo] = useState(`${thisYear()}-12-31`);
  const prev = useLoad(() => api.get(`/api/accounting/datev/preview?from=${from}&to=${to}`), [from, to]);
  const [year, setYear] = useState(thisYear());
  const periods = useLoad(() => api.get(`/api/accounting/periods?year=${year}`), [year]);
  const [through, setThrough] = useState('');
  const p = prev.data;
  const lockedCount = (periods.data?.periods ?? []).filter((x: any) => x.locked).length;
  return (
    <>
      <div className="card" data-tour="acc-datev">
        <h2>DATEV export for your tax advisor</h2>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div style={{ width: 150 }}>
            <Field label="From">
              <Input type="date" value={from} onChange={setFrom} />
            </Field>
          </div>
          <div style={{ width: 150 }}>
            <Field label="Bis">
              <Input type="date" value={to} onChange={setTo} />
            </Field>
          </div>
        </div>
        {p ? (
          <>
            <p>
            <strong>{p.entries}</strong> journal entries, <strong>{p.rows}</strong> rows · <span className="muted">{p.format}</span>
            </p>
            {(p.warnings ?? []).map((w: string) => (
              <p key={w} className="bo-warn">{w}</p>
            ))}
          </>
        ) : prev.error ? (
          <p style={{ color: 'var(--red)' }}>{prev.error}</p>
        ) : (
          <Spinner />
        )}
        {!st.datev_ready && <p className="bo-warn">Enter your advisor and client numbers under “Settings → DATEV” first.</p>}
        <div className="row">
          <a className={`btn${!st.datev_ready || !p?.entries ? ' disabled' : ''}`} aria-disabled={!st.datev_ready || !p?.entries} href={st.datev_ready && p?.entries ? dlHref('/api/accounting/datev/export', { from, to }) : undefined} data-tour="acc-datev-export">
            <Icon name="download" /> Buchungsstapel (EXTF, CSV)
          </a>
          <a className="btn secondary" href={dlHref('/api/accounting/datev/documents', { from, to })} data-tour="acc-datev-docs">
            <Icon name="download" /> Receipts (ZIP with document.xml)
          </a>
        </div>
        <p className="muted small">
          Format: EXTF 700, posting batch (category 21, format version 13), Windows-1252, semicolon-delimited, tax via BU codes, and document links (BEDI). The receipt ZIP contains DATEV <code>document.xml</code> for inbound and outbound invoices (Belegtransfer / Unternehmen online). Cost centers are not included. Test the import with your tax advisor first; this export is not DATEV-certified.
        </p>
      </div>
      <div className="card" data-tour="acc-lock">
        <h2>Period lock</h2>
        <p className="muted">
          Locked months are closed: no entries, including reversals, can be posted there. Post corrections in the current month. <strong>This cannot be undone.</strong>
        </p>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div style={{ width: 110 }}>
            <Field label="Jahr">
              <Input type="number" value={year} onChange={(v) => setYear(Number(v) || thisYear())} />
            </Field>
          </div>
        </div>
        {periods.data ? (
          <div className="bo-months">
            {periods.data.periods.map((m: any) => (
              <button key={m.period} type="button" className={`bo-month${m.locked ? ' locked' : ''}${through === m.period ? ' picked' : ''}`} disabled={m.locked} onClick={() => setThrough(through === m.period ? '' : m.period)} title={m.locked ? `Locked by ${m.locked_by ?? ''} on ${d(m.locked_at)}` : `${m.entries} journal entries`}>
                {new Date(year, Number(m.period.slice(5)) - 1, 1).toLocaleDateString('en-US', { month: 'short' })}
                <small>{m.locked ? <Icon name="lock" size={12} /> : `${m.entries}`}</small>
              </button>
            ))}
          </div>
        ) : (
          <Spinner />
        )}
        <div style={{ marginTop: 12 }}>
          <button
            className="btn danger"
            disabled={!through}
            onClick={async () => {
              if (!confirmAsk(`Lock all months through ${through.slice(5)}/${through.slice(0, 4)}? This cannot be undone.`)) return;
              if (await act(() => api.post('/api/accounting/periods/lock', { through }), 'Period locked')) (setThrough(''), void periods.reload(), onChange());
            }}
          >
            <Icon name="lock" /> {through ? `Lock through ${through.slice(5)}/${through.slice(0, 4)}` : 'Select a month'}
          </button>
          <span className="muted small" style={{ marginLeft: 10 }}>{lockedCount} of 12 months in {year} are locked.</span>
        </div>
      </div>
    </>
  );
}

// --- chart of accounts -------------------------------------------------------------------------------------------------------

const A_TYPE: Record<string, string> = { asset: 'Assets', liability: 'Liabilities', equity: 'Equity', income: 'Income', expense: "Expenses" };

export function AccountsTab({ onChange }: { onChange: () => void }) {
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [add, setAdd] = useState(false);
  const list = useLoad(() => api.get(`/api/accounting/accounts?${new URLSearchParams({ ...(q ? { q } : {}), ...(type ? { type } : {}) })}`), [q, type]);
  const rows: any[] = list.data ?? [];
  return (
    <>
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <div style={{ width: 220 }}>
          <Field label="Search">
          <Input value={q} onChange={setQ} placeholder="Number or name" />
          </Field>
        </div>
        <div style={{ width: 160 }}>
          <Field label="Art">
            <Select value={type} onChange={setType} placeholder="All" options={Object.entries(A_TYPE)} />
          </Field>
        </div>
        <div style={{ marginLeft: 'auto', marginBottom: 12 }}>
          <button className="btn" onClick={() => setAdd(true)}>
            Create account
          </button>
        </div>
      </div>
      {list.loading && !list.data ? (
        <Spinner />
      ) : (
        <div className="table-wrap" data-tour="acc-accounts">
          <table className="t">
            <thead>
              <tr>
                <th>Account</th>
                <th>Name</th>
                <th>Art</th>
                <th>Group</th>
                <th className="num">Bookings</th>
                <th>Active</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id} style={a.active ? undefined : { opacity: 0.55 }}>
                  <td className="mono">{a.number}</td>
                  <td>
                    {a.name} {a.custom ? <Badge tone="blue">Custom</Badge> : null} {a.kind ? <Badge>{a.kind}</Badge> : null}
                  </td>
                  <td>{A_TYPE[a.type] ?? a.type}</td>
                  <td className="muted small">{a.grp}</td>
                  <td className="num">{a.lines}</td>
                  <td>
                    <input type="checkbox" checked={!!a.active} aria-label={`${a.number} active`} onChange={async (e) => (await act(() => api.patch(`/api/accounting/accounts/${a.id}`, { active: e.target.checked }))) && (void list.reload(), onChange())} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {add && <AddAccount onClose={() => setAdd(false)} onDone={() => (setAdd(false), void list.reload(), onChange())} />}
    </>
  );
}

function AddAccount({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ number: '', name: '', type: 'expense', grp: '' });
  return (
    <Modal
      title="Create account"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>Cancel</button>
            <button className="btn" onClick={async () => (await act(() => api.post('/api/accounting/accounts', f), 'Account created')) && onDone()}>Create</button>
        </>
      }
    >
      <div className="grid2">
        <Field label="Account number (4–8 digits)">
          <Input value={f.number} onChange={(v) => setF({ ...f, number: v })} />
        </Field>
        <Field label="Art">
          <Select value={f.type} onChange={(v) => setF({ ...f, type: v })} options={Object.entries(A_TYPE)} />
        </Field>
      </div>
      <Field label="Name">
        <Input value={f.name} onChange={(v) => setF({ ...f, name: v })} />
      </Field>
      <Field label="Management report group (optional)">
        <Input value={f.grp} onChange={(v) => setF({ ...f, grp: v })} placeholder="z. B. other_costs" />
      </Field>
    </Modal>
  );
}

// --- settings ----------------------------------------------------------------------------------------------------------------

export function SettingsTab({ onChange }: { onChange: () => void }) {
  const s = useLoad(() => api.get('/api/accounting/settings'), []);
  const inbound = useLoad(() => api.get('/api/accounting/inbound'), []);
  const [f, setF] = useState<any>();
  useEffect(() => {
    const x = s.data;
    if (x && !f) setF({ vat_mode: x.vat_mode, vat_method: x.vat_method, fy_start_month: String(x.fy_start_month), autopost: { ...x.autopost }, mapping: { ...x.mapping }, datev: { ...x.datev }, receipts: { auto_extract: x.receipts.auto_extract, allowed_senders: (x.receipts.allowed_senders ?? []).join('\n') } });
  }, [s.data]);
  if (!f || !s.data) return s.error ? <p style={{ color: 'var(--red)' }}>{s.error}</p> : <Spinner />;
  const labels: Record<string, string> = s.data.mapping_labels ?? {};
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  const nest = (k: string, kk: string, v: any) => setF((x: any) => ({ ...x, [k]: { ...x[k], [kk]: v } }));
  const save = async () => {
    const body = { ...f, fy_start_month: Number(f.fy_start_month), datev: { ...f.datev, account_length: Number(f.datev.account_length) }, receipts: { auto_extract: f.receipts.auto_extract, allowed_senders: f.receipts.allowed_senders.split(/[\s,;]+/).filter(Boolean) } };
    if (await act(() => api.put('/api/accounting/settings', body), "Saved")) (void s.reload(), onChange());
  };
  return (
    <>
      <div className="card">
        <h2>VAT and fiscal year</h2>
        <p className="muted small">Chart of accounts: <strong>{s.data.standard.toUpperCase()}</strong> (cannot be changed after the first journal entry).</p>
        <div className="grid3">
          <Field label="VAT">
            <Select value={f.vat_mode} onChange={(v) => set('vat_mode', v)} options={[['regular', 'Standard VAT'], ['small', 'Small business (§ 19)']]} />
          </Field>
          <Field label="VAT accounting method" hint="Accrual: by invoice date. Cash: when payment is received.">
            <Select value={f.vat_method} onChange={(v) => set('vat_method', v)} options={[['soll', 'Accrual basis'], ['ist', 'Cash basis']]} />
          </Field>
          <Field label="Fiscal year starts in">
            <Select value={f.fy_start_month} onChange={(v) => set('fy_start_month', v)} options={Array.from({ length: 12 }, (_, i) => [String(i + 1), new Date(2000, i, 1).toLocaleDateString('en-US', { month: 'long' })] as [string, string])} />
          </Field>
        </div>
      </div>
      <div className="card" data-tour="acc-autopost">
        <h2>Automatic posting</h2>
        <p className="muted small">What HyperLevel posts automatically. Each entry has a unique key and is never duplicated.</p>
        <Check checked={f.autopost.invoices} onChange={(v) => nest('autopost', 'invoices', v)} label="Invoices when sent (receivable, income, VAT; reverse canceled invoices)" />
        <Check checked={f.autopost.payments} onChange={(v) => nest('autopost', 'payments', v)} label="Invoice payments (bank or Stripe clearing account)" />
        <Check checked={f.autopost.stripe} onChange={(v) => nest('autopost', 'stripe', v)} label="Stripe payouts, fees, and refunds" />
        <Check checked={f.autopost.skip_linked} onChange={(v) => nest('autopost', 'skip_linked', v)} label="Skip invoices linked to Norman to avoid duplicate entries" />
      </div>
      <div className="card" data-tour="acc-mapping">
        <h2>Key accounts</h2>
        <p className="muted small">Automatic postings use these accounts. Defaults match the selected chart of accounts.</p>
        <div className="grid3">
          {Object.entries(labels).map(([k, label]) => (
            <Field key={k} label={label}>
              <Input list="acc-accounts" value={f.mapping[k] ?? ''} onChange={(v) => nest('mapping', k, v)} />
            </Field>
          ))}
        </div>
      </div>
      <div className="card" data-tour="acc-datev-settings">
        <h2>DATEV</h2>
        <div className="grid2">
          <Field label="Advisor number">
            <Input value={f.datev.berater} onChange={(v) => nest('datev', 'berater', v)} />
          </Field>
          <Field label="Client number">
            <Input value={f.datev.mandant} onChange={(v) => nest('datev', 'mandant', v)} />
          </Field>
          <Field label="General ledger account length" hint="Usually 4. Account numbers are padded with zeros.">
            <Input type="number" value={f.datev.account_length} onChange={(v) => nest('datev', 'account_length', v)} />
          </Field>
          <Field label="Batch description (max. 30 characters)">
            <Input value={f.datev.name} onChange={(v) => nest('datev', 'name', v)} />
          </Field>
        </div>
      </div>
      <div className="card" data-tour="acc-inbound">
        <h2>Receipt intake</h2>
        <Check checked={f.receipts.auto_extract} onChange={(v) => nest('receipts', 'auto_extract', v)} label="Extract data from photos and PDFs with AI (requires an image-capable AI connection)" />
        <Field label="Allowed senders (one address or @domain per line; leave empty to allow anyone with the key)">
          <Textarea value={f.receipts.allowed_senders} onChange={(v) => nest('receipts', 'allowed_senders', v)} rows={3} />
        </Field>
        <p className="muted small">
          Email forwarding: A forwarding service (Cloudflare Email Workers, Make, Zapier, n8n, etc.) sends attachments as JSON to this address. Keep the key private and rotate it if you suspect it has been exposed.
        </p>
        {inbound.data && (
          <div className="row" style={{ alignItems: 'center' }}>
            <div className="grow">
              <CodeBox text={inbound.data.url} />
            </div>
            <button className="btn secondary" onClick={async () => confirmAsk('Generate a new key? The old address will stop working.') && (await act(() => api.post('/api/accounting/inbound/rotate'), 'Key rotated')) && void inbound.reload()}>
              Rotate key
            </button>
          </div>
        )}
      </div>
      <button className="btn" onClick={save} data-tour="acc-save">
        Save
      </button>
    </>
  );
}
