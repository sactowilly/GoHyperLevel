import { useEffect, useState } from 'react';
import { Icon } from '../icons';
import { api, d, dt, money } from '../api';
import { Badge, Check, Copy, Empty, Field, Input, Link, Modal, PageHead, Select, Spinner, Stat, Tabs, Textarea, act, confirmAsk, useLoad } from '../ui';
import { Callout, Facts, Fold, Item, Panel, StatusBadge, euroText, parseEuro } from './CreatorKit';
import { SortableGrid } from '../sortable/Sortable';

/**
 * Dunning: failed subscription and installment payments (cases, reminders with a link to the billing page, access pause),
 * overdue invoices (payment reminders and two reminder stages with fees and late interest, approval or automatic) and the
 * billing page customers use to update their card. Docs: docs/dunning.md.
 */

const numList = (s: string) => [...new Set(s.split(/[\s,;]+/).map((x) => Number(x)).filter((x) => Number.isFinite(x) && x >= 0))].sort((a, b) => a - b);
const listText = (a: number[] | undefined) => (a ?? []).join(', ');

// --- cases of failed subscription payments -------------------------------------------------------------------------------------

function CaseDialog({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { data, reload } = useLoad(() => api.get(`/api/dunning/cases/${id}`), [id]);
  if (!data)
    return (
      <Modal title="Payment failure" onClose={onClose}>
        <Spinner />
      </Modal>
    );
  const c = data;
  const run = async (path: string, ok: string, body: any = {}) => {
    if (await act(() => api.post(`/api/dunning/cases/${id}/${path}`, body), ok)) {
      reload();
      onChanged();
    }
  };
  const live = c.status === 'open' || c.status === 'failed';
  return (
    <Modal
      title="Payment failure"
      wide
      onClose={onClose}
      footer={
        live ? (
          <>
            <button className="btn secondary" onClick={() => run('remind', "Reminder sent")} data-tour="case-remind">
              Send reminder
            </button>
            {c.stripe_invoice && (
              <button className="btn secondary" onClick={() => run('retry', 'Payment retried')}>
                Retry payment now
              </button>
            )}
            {c.contact?.id && c.product_id && (
              <button className="btn secondary" onClick={() => run('access', c.access_paused ? 'Access resumed' : 'Access paused', { on: !!c.access_paused })}>
                {c.access_paused ? 'Resume access' : 'Pause access'}
              </button>
            )}
            <button
              className="btn secondary"
              onClick={() => {
                const reason = window.prompt('Why are you closing this case? (for example, “paid by bank transfer”)', '');
                if (reason !== null) void run('close', 'Case closed', { reason });
              }}
            >
              Close case
            </button>
          </>
        ) : undefined
      }
    >
      <Facts
        rows={[
          ["Contact", c.contact?.id ? <Link to={`contacts/${c.contact.id}`}>{c.contact.name || 'Open contact'}</Link> : 'Unassigned'],
          ["Product", c.product_name],
          ["Amount", money(c.amount_cents, c.currency)],
          ['Status', <StatusBadge key="s" status={c.status} />],
          ["Attempts", c.attempts],
          ['First failure', dt(c.first_failed_at)],
          ['Next attempt', c.next_attempt_at ? dt(c.next_attempt_at) : ''],
          ["Access", c.access_paused ? 'Paused' : 'Active'],
          ["Reason", c.reason],
          ['Recovered', c.recovered_at ? dt(c.recovered_at) : ''],
          ["Closed", c.closed_reason],
        ]}
      />
      <h4 style={{ margin: '16px 0 8px' }}>History</h4>
      <div className="cr-list">
        {c.events.map((e: any, i: number) => (
          <Item key={i}>
            <strong>{EVENT_LABEL[e.kind] ?? e.kind}</strong> <span className="muted small">{dt(e.at)}</span>
            {e.detail && <div className="cr-sub">{e.detail}</div>}
          </Item>
        ))}
        {!c.events.length && <p className="muted">No entries yet.</p>}
      </div>
    </Modal>
  );
}
const EVENT_LABEL: Record<string, string> = { opened: 'Case opened', failed: "Payment failed", reminder: "Reminder sent", retry: 'Retried', final: 'Failed permanently', recovered: 'Payment recovered', closed: "Closed", access_off: 'Access paused', access_on: 'Access resumed', card_updated: 'Card updated' };

function BillingLinkDialog({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<any[]>([]);
  const [pick, setPick] = useState<any>(null);
  const [link, setLink] = useState<{ url: string; expires_at: string; sent?: string } | null>(null);
  useEffect(() => {
    if (q.trim().length < 2) return setFound([]);
    const t = setTimeout(() => api.get(`/api/contacts?q=${encodeURIComponent(q.trim())}&limit=6`).then((r) => setFound(r.contacts ?? r ?? [])).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [q]);
  const make = async (send?: 'email' | 'sms') => {
    const r = await act(() => api.post('/api/dunning/billing-link', { contact_id: pick.id, ...(send ? { send } : {}) }), send ? "Sent" : undefined);
    if (r) setLink(r);
  };
  return (
    <Modal title="Subscription management link" onClose={onClose}>
      <p className="cr-hint">The link opens a page where the customer can manage their payment method, invoices, and subscription without signing in. It is personal and expires.</p>
      {!pick ? (
        <>
          <Field label="Search contacts">
            <Input value={q} onChange={setQ} placeholder="Name or email" autoFocus />
          </Field>
          <div className="cr-list">
            {found.map((c: any) => (
              <Item key={c.id} onClick={() => setPick(c)}>
                <strong>{[c.first_name, c.last_name].filter(Boolean).join(' ') || c.email}</strong>
                <div className="cr-sub">{c.email}</div>
              </Item>
            ))}
          </div>
        </>
      ) : (
        <>
          <Item side={<button className="btn small secondary" onClick={() => (setPick(null), setLink(null))}>Change</button>}>
            <strong>{[pick.first_name, pick.last_name].filter(Boolean).join(' ') || pick.email}</strong>
            <div className="cr-sub">{pick.email}</div>
          </Item>
          <div className="actions" style={{ margin: '12px 0' }}>
            <button className="btn" onClick={() => make()}>
              Create link
            </button>
            <button className="btn secondary" onClick={() => make('email')} disabled={!pick.email}>
              Send by e-mail
            </button>
            <button className="btn secondary" onClick={() => make('sms')} disabled={!pick.phone}>
              Send by SMS
            </button>
          </div>
          {link && (
            <Callout tone="info">
              <p>
                <span className="cr-code">{link.url}</span> <Copy text={link.url} />
              </p>
              <p className="small muted">Valid until {d(link.expires_at)}.{link.sent ? ` Sent by ${link.sent === 'email' ? 'e-mail' : 'SMS'}.` : ''}</p>
            </Callout>
          )}
        </>
      )}
    </Modal>
  );
}

function CasesTab({ overview, reloadOverview }: { overview: any; reloadOverview: () => void }) {
  const [status, setStatus] = useState('live');
  const cases = useLoad(() => api.get<any[]>('/api/dunning/cases?limit=200'), []);
  const [open, setOpen] = useState('');
  const [linking, setLinking] = useState(false);
  const list = (cases.data ?? []).filter((c) => (status === 'live' ? c.status === 'open' || c.status === 'failed' : status === 'all' ? true : c.status === status));
  const o = overview?.cases;
  return (
    <>
      <SortableGrid id="dunning-stats" className="stats" data-tour="dunning-stats">
        <Stat label="Open cases" value={o?.open ?? '–'} sub="Stripe will retry" />
        <Stat label="Failed permanently" value={o?.failed ?? '–'} sub={o?.failed ? 'Access paused according to settings' : undefined} />
        <Stat label="Revenue at risk" value={o ? money(o.at_risk_cents) : '–'} />
        <Stat label="Recovered in 30 days" value={o ? `${o.recovered_30d} · ${money(o.recovered_cents)}` : '–'} />
      </SortableGrid>
      {overview && !overview.stripe.connected && (
        <Callout tone="warn">
          <strong>Stripe is not connected.</strong> Without a Stripe webhook, dunning cannot detect payment failures. Connect Stripe under <Link to="settings/stripe">Settings → Stripe</Link>; the setup guide lists the required events.
        </Callout>
      )}
      {overview && overview.stripe.connected && !overview.settings.sub_enabled && <Callout tone="warn">Dunning for subscription payments is disabled (see the Settings tab).</Callout>}
      <Panel
        title="Failed subscription and installment payments"
        sub="Track failed payments and send reminders with a link for customers to update their own card."
        wide
        tour="dunning-cases"
        actions={
          <>
            <Select value={status} onChange={setStatus} options={[['live', 'Open and failed'], ['recovered', 'Recovered'], ['closed', "Closed"], ['all', "All"]]} />
            <button className="btn secondary" data-tour="dunning-link" onClick={() => setLinking(true)}>
              <Icon name="link" /> Create subscription link
            </button>
          </>
        }
      >
        {cases.loading && !cases.data ? (
          <Spinner />
        ) : list.length ? (
          <div className="cr-list">
            {list.map((c) => (
              <Item
                key={c.id}
                tone={c.status === 'failed' ? 'bad' : c.status === 'open' ? 'warn' : c.status === 'recovered' ? 'ok' : undefined}
                onClick={() => setOpen(c.id)}
                side={
                  <>
                    <StatusBadge status={c.status} />
                    {c.access_paused && <Badge tone="yellow">Access paused</Badge>}
                  </>
                }
              >
                <strong>{c.contact?.name || 'Unknown contact'}</strong> · {c.product_name || "Subscription"} · {money(c.amount_cents, c.currency)}
                <div className="cr-sub">
                  Since {d(c.first_failed_at)} · {c.attempts} {c.attempts === 1 ? 'attempt' : 'attempts'}
                  {c.next_attempt_at ? ` · next ${dt(c.next_attempt_at)}` : ''}
                  {c.reason ? ` · ${c.reason}` : ''}
                </div>
              </Item>
            ))}
          </div>
        ) : (
          <Empty>{status === 'live' ? 'No open payment failures. Great.' : 'There are no cases in this view.'}</Empty>
        )}
      </Panel>
      {open && <CaseDialog id={open} onClose={() => setOpen('')} onChanged={() => (cases.reload(), reloadOverview())} />}
      {linking && <BillingLinkDialog onClose={() => setLinking(false)} />}
    </>
  );
}

// --- overdue invoices ----------------------------------------------------------------------------------------------------------

function NoticeDialog({ notice, onClose, onChanged }: { notice: any; onClose: () => void; onChanged: () => void }) {
  const [subject, setSubject] = useState(notice.subject);
  const [body, setBody] = useState(notice.body);
  const live = notice.status === 'pending' || notice.status === 'failed';
  const dirty = subject !== notice.subject || body !== notice.body;
  const done = (ok: string) => () => {
    onChanged();
    onClose();
    return ok;
  };
  const send = async () => {
    if (dirty && !(await act(() => api.patch(`/api/dunning/notices/${notice.id}`, { subject, body })))) return;
    if (await act(() => api.post(`/api/dunning/notices/${notice.id}/send`), 'Reminder sent')) done('')();
  };
  return (
    <Modal
      title={`${notice.label} · Invoice ${notice.invoice_number}`}
      wide
      onClose={onClose}
      footer={
        <>
          <a className="btn secondary" href={notice.pdf_url} target="_blank" rel="noreferrer">
            View PDF
          </a>
          {live && (
            <>
              <button className="btn secondary" onClick={async () => (await act(() => api.post(`/api/dunning/notices/${notice.id}/dismiss`), 'Discarded')) && done('')()}>
                Discard
              </button>
              <button className="btn" data-tour="notice-send" onClick={send}>
                {dirty ? 'Save and send' : "Send now"}
              </button>
            </>
          )}
          {notice.status === 'sent' && (
            <button className="btn secondary" onClick={async () => confirmAsk('Send this reminder again?') && (await act(() => api.post(`/api/dunning/notices/${notice.id}/resend`), 'Reminder sent again')) && done('')()}>
              Send again
            </button>
          )}
        </>
      }
    >
      <Facts
        rows={[
          ["Contact", notice.contact?.name],
          ['Status', <StatusBadge key="s" status={notice.status} />],
          ["Invoice", money(notice.principal_cents, notice.currency)],
          ['Previous reminder fees', notice.prior_fee_cents ? money(notice.prior_fee_cents, notice.currency) : ''],
          ['Reminder fee', notice.fee_cents ? money(notice.fee_cents, notice.currency) : ''],
          ['Late interest', notice.interest_cents ? `${money(notice.interest_cents, notice.currency)} (${String(notice.interest_rate)}% p.a.)` : ''],
          ['Flat fee (§ 288(5) BGB)', notice.flat_fee_cents ? money(notice.flat_fee_cents, notice.currency) : ''],
          ['Total', <strong key="t">{money(notice.total_cents, notice.currency)}</strong>],
          ['Payment deadline', notice.deadline_at ? d(notice.deadline_at) : ''],
          ['Days overdue', notice.days_overdue],
          ["Sent", notice.sent_at ? dt(notice.sent_at) : ''],
          ["Error", notice.error],
        ]}
      />
      <Field label="Subject">
        <Input value={subject} onChange={setSubject} disabled={!live} maxLength={300} />
      </Field>
      <Field label="Message" hint="Amounts and the deadline appear in the PDF; you can edit this message.">
        <Textarea value={body} onChange={setBody} disabled={!live} rows={12} />
      </Field>
    </Modal>
  );
}

function InvoicesTab({ overview, reloadOverview, goSettings }: { overview: any; reloadOverview: () => void; goSettings: () => void }) {
  const pending = useLoad(() => api.get<any[]>('/api/dunning/notices?status=pending&limit=100'), []);
  const sent = useLoad(() => api.get<any[]>('/api/dunning/notices?status=sent&limit=30'), []);
  const invoices = useLoad(() => api.get<any[]>('/api/dunning/invoices'), []);
  const [open, setOpen] = useState<any>(null);
  const [preview, setPreview] = useState<{ due: any[] } | null>(null);
  const mode = overview?.settings.invoice_mode ?? 'off';
  const refresh = () => {
    pending.reload();
    sent.reload();
    invoices.reload();
    reloadOverview();
  };
  const check = async () => {
    const r = await act(() => api.post('/api/dunning/run', { dry_run: true }));
    if (r) setPreview(r);
  };
  const prepare = async (inv: any, now: boolean) => {
    if (now && !confirmAsk(`Send the next reminder for invoice ${inv.number} to ${inv.contact.name} now?`)) return;
    if (await act(() => api.post(`/api/dunning/invoices/${inv.id}/notice`, { send: now }), now ? 'Reminder sent' : 'Draft is ready for approval')) refresh();
  };
  const hold = async (inv: any, on: boolean) => {
    const reason = on ? window.prompt('Reason for pausing reminders (for example, “payment arrangement”)', '') : '';
    if (reason === null) return;
    if (await act(() => api.post(`/api/dunning/invoices/${inv.id}/hold`, { on, reason }), on ? 'Reminders paused' : 'Reminder pause removed')) refresh();
  };
  return (
    <>
      <Callout tone={mode === 'off' ? 'warn' : 'info'} tour="dunning-mode">
        {mode === 'off' && (
          <>
            <strong>Invoice dunning is off.</strong> Nothing is sent until you enable it. Start with approval, then switch to automatic sending if you choose.{' '}
          </>
        )}
        {mode === 'approval' && (
          <>
            <strong>Approval required:</strong> Due reminders wait here for you to review and send them.{' '}
          </>
        )}
        {mode === 'auto' && (
          <>
            <strong>Automatic:</strong> Due reminders are sent immediately. You can pause reminders for individual invoices.{' '}
          </>
        )}
        <button className="btn small secondary" onClick={goSettings}>
          Settings
        </button>{' '}
        <button className="btn small secondary" onClick={check} data-tour="dunning-check">
          Check now (dry run)
        </button>
      </Callout>
      <div className="cr-panels two">
        <Panel title="Awaiting approval" sub="Review, edit, send, or discard reminders." tour="dunning-approval">
          {pending.data?.length ? (
            <div className="cr-list">
              {pending.data.map((n) => (
                <Item key={n.id} tone="warn" onClick={() => setOpen(n)} side={<strong>{money(n.total_cents, n.currency)}</strong>}>
                  <strong>{n.label}</strong> · Invoice {n.invoice_number}
                  <div className="cr-sub">
                    {n.contact?.name} · {n.days_overdue} days overdue
                  </div>
                </Item>
              ))}
            </div>
          ) : (
            <Empty>Nothing is awaiting approval.</Empty>
          )}
        </Panel>
        <Panel title="Overdue invoices" sub="Unpaid invoices past their due date." tour="dunning-invoices">
          {invoices.data?.length ? (
            <div className="cr-list">
              {invoices.data.map((inv) => (
                <Item
                  key={inv.id}
                  tone={inv.held ? undefined : inv.level >= 2 ? 'bad' : 'warn'}
                  side={
                    <>
                      {inv.held ? (
                        <button className="btn small secondary" onClick={() => hold(inv, false)}>
                          Resume reminders
                        </button>
                      ) : (
                        <>
                          {inv.next_label && inv.last_status !== 'pending' && (
                            <button className="btn small secondary" onClick={() => prepare(inv, false)}>
                              Draft: {inv.next_label}
                            </button>
                          )}
                          {inv.next_label && inv.last_status !== 'pending' && (
                            <button className="btn small" onClick={() => prepare(inv, true)}>
                              Send now
                            </button>
                          )}
                          <button className="btn small secondary" onClick={() => hold(inv, true)}>
                            Pause reminders
                          </button>
                        </>
                      )}
                    </>
                  }
                >
                  <strong>{inv.number}</strong> · {inv.contact.name} · {money(inv.total_cents, inv.currency)}
                  <div className="cr-sub">
                    {inv.days_overdue} days overdue ·{' '}
                    {inv.last_status === 'pending'
                      ? `${inv.level_label} awaiting approval`
                      : `Status: ${inv.level_label}${inv.next_label ? ` · Next: ${inv.next_label} (${money(inv.next_total_cents, inv.currency)})` : ' · all stages complete'}`}
                    {inv.held ? ' · reminders paused' : ''}
                  </div>
                </Item>
              ))}
            </div>
          ) : (
            <Empty>No overdue invoices.</Empty>
          )}
        </Panel>
        <Panel title="Recently sent" wide>
          {sent.data?.length ? (
            <div className="cr-list">
              {sent.data.map((n) => (
                <Item key={n.id} onClick={() => setOpen(n)} side={<StatusBadge status={n.status} />}>
                  <strong>{n.label}</strong> · Invoice {n.invoice_number} · {n.contact?.name}
                  <div className="cr-sub">
                    {dt(n.sent_at)} · {money(n.total_cents, n.currency)}
                  </div>
                </Item>
              ))}
            </div>
          ) : (
            <Empty>No reminders have been sent yet.</Empty>
          )}
        </Panel>
      </div>
      {open && <NoticeDialog notice={open} onClose={() => setOpen(null)} onChanged={refresh} />}
      {preview && (
        <Modal title="Dry run" onClose={() => setPreview(null)}>
          <p className="cr-hint">This preview shows what dunning would do now. Nothing was sent or created.</p>
          {preview.due.length ? (
            <div className="cr-list">
              {preview.due.map((n: any) => (
                <Item key={n.invoice_id} tone={n.held ? undefined : 'warn'}>
                  <strong>{n.label}</strong> · Invoice {n.number}
                  <div className="cr-sub">
                    {n.days_overdue} days overdue · {money(n.total_cents ?? 0)}
                    {n.held ? ' · reminders paused; will be skipped' : ''}
                  </div>
                </Item>
              ))}
            </div>
          ) : (
            <Empty>No reminders are due right now.</Empty>
          )}
        </Modal>
      )}
    </>
  );
}

// --- the billing page: what customers may do ----------------------------------------------------------------------------------

function BillingTab() {
  const products = useLoad(() => api.get<any[]>('/api/dunning/products'), []);
  const [linking, setLinking] = useState(false);
  const save = async (p: any, patch: any) => {
    if (await act(() => api.put(`/api/dunning/products/${p.id}`, patch), "Saved")) products.reload();
  };
  return (
    <>
      <Callout tone="info" tour="billing-intro">
        Customers manage their subscription on a dedicated page: they can update payment methods, view invoices, pause or cancel, and change plans without signing in, using a personal link. The link is included in reminder e-mails, in the member area under **My subscription**, or can be created by you. Choose what each subscription allows here.{' '}
        <button className="btn small secondary" onClick={() => setLinking(true)}>
          Create link
        </button>
      </Callout>
      <Panel title="Subscriptions and customer options" wide tour="billing-products">
        {products.loading && !products.data ? (
          <Spinner />
        ) : products.data?.length ? (
          <div className="cr-list">
            {products.data.map((p) => (
              <Item key={p.id}>
                <strong>{p.name}</strong> <span className="muted">· {money(p.price_cents, p.currency)} / {p.recurring === 'year' ? 'year' : 'month'}</span>
                <div className="cr-form-row" style={{ marginTop: 10 }}>
                  <Check checked={p.allow_cancel} onChange={(v) => save(p, { allow_cancel: v })} label="Allow cancellation" />
                  <Check checked={p.allow_pause} onChange={(v) => save(p, { allow_pause: v })} label="Allow pausing" />
                  <Field label="Cancellation takes effect">
                    <Select value={p.cancel_mode} onChange={(v) => save(p, { cancel_mode: v })} options={[['period_end', 'At the end of the paid period'], ['now', 'Immediately']]} />
                  </Field>
                </div>
                {products.data!.length > 1 && (
                  <Field label="Allow plan changes to" hint="Only other active subscriptions in the same currency.">
                    <div className="cr-chips">
                      {products.data!
                        .filter((x) => x.id !== p.id && x.currency === p.currency)
                        .map((x) => {
                          const on = p.switch_to.includes(x.id);
                          return (
                            <button key={x.id} type="button" className="cr-chip" aria-pressed={on} style={on ? { background: 'var(--brand-soft)', borderColor: 'var(--brand)' } : undefined} onClick={() => save(p, { switch_to: on ? p.switch_to.filter((y: string) => y !== x.id) : [...p.switch_to, x.id] })}>
                              {on ? '✓ ' : ''}
                              {x.name}
                            </button>
                          );
                        })}
                    </div>
                  </Field>
                )}
              </Item>
            ))}
          </div>
        ) : (
          <Empty action={<Link to="products" className="btn">Go to products</Link>}>There are no subscription products yet. Create a product with monthly or annual billing.</Empty>
        )}
      </Panel>
      {linking && <BillingLinkDialog onClose={() => setLinking(false)} />}
    </>
  );
}

// --- settings -----------------------------------------------------------------------------------------------------------------------

function SettingsTab() {
  const { data, reload } = useLoad(() => api.get('/api/dunning/settings'), []);
  const [s, setS] = useState<any>(null);
  useEffect(() => {
    if (data) setS(JSON.parse(JSON.stringify(data.settings)));
  }, [data]);
  if (!s) return <Spinner />;
  const sub = s.sub;
  const inv = s.inv;
  const setSub = (p: any) => setS({ ...s, sub: { ...sub, ...p } });
  const setInv = (p: any) => setS({ ...s, inv: { ...inv, ...p } });
  const setLevel = (i: number, p: any) => setInv({ levels: inv.levels.map((l: any, j: number) => (j === i ? { ...l, ...p } : l)) });
  const save = async () => {
    const r = await act(() => api.put('/api/dunning/settings', s), "Settings saved");
    if (r) {
      setS(r.settings);
      reload();
    }
  };
  const reset = (part: 'sub' | 'inv') => confirmAsk('Reset to the defaults?') && setS({ ...s, [part]: JSON.parse(JSON.stringify(data.defaults[part])) });
  return (
    <>
      <div className="cr-panels two">
        <Panel title="Subscription and installment payments" sub="Choose what happens when a payment fails." tour="dunning-settings-sub" actions={<button className="btn small secondary" onClick={() => reset('sub')}>Reset</button>}>
          <Check checked={sub.enabled} onChange={(v) => setSub({ enabled: v })} label="Enable dunning for subscription payments" />
          <Field label="Retry failed payments" hint={sub.retry_mode === 'stripe' ? 'Stripe retries automatically with Smart Retries. Set the retry count and timing in the Stripe dashboard under Settings → Subscriptions and emails → Failed payments.' : 'HyperLevel retries the open invoice on the days you specify. Turn off Stripe retries when using this option.'}>
            <Select value={sub.retry_mode} onChange={(v) => setSub({ retry_mode: v })} options={[['stripe', 'Stripe (Smart Retries)'], ['own', 'HyperLevel (custom schedule)']]} />
          </Field>
          {sub.retry_mode === 'own' && (
            <Field label="Retry on these days after failure" hint="Enter numbers separated by commas, such as 1, 3, 5, 7">
              <Input value={listText(sub.retry_days)} onChange={(v) => setSub({ retry_days: numList(v) })} />
            </Field>
          )}
          <Field label="Send reminders on these days (0 = immediately)" hint="E-mail includes a subscription management link. Enter numbers separated by commas, such as 0, 3, 7">
            <Input value={listText(sub.reminder_days)} onChange={(v) => setSub({ reminder_days: numList(v) })} />
          </Field>
          <Check checked={sub.send_sms} onChange={(v) => setSub({ send_sms: v })} label="Also send SMS reminders" />
          <div className="cr-form-row">
            <Field label="Pause access after this many days" hint="0 = wait until Stripe stops retrying">
              <Input type="number" min={0} max={90} value={sub.final_after_days} onChange={(v) => setSub({ final_after_days: Math.max(0, Number(v) || 0) })} />
            </Field>
            <Field label="After final payment failure">
              <Select value={sub.access_on_final} onChange={(v) => setSub({ access_on_final: v })} options={[['pause', 'Pause access'], ['keep', 'Keep access']]} />
            </Field>
          </div>
          <Check checked={sub.cancel_on_final} onChange={(v) => setSub({ cancel_on_final: v })} label="Also cancel the subscription in Stripe" />
          <div className="cr-form-row">
            <Field label="Card update method">
              <Select value={sub.billing_method} onChange={(v) => setSub({ billing_method: v })} options={[['setup', 'HyperLevel page + Stripe Checkout'], ['portal', 'Stripe customer portal']]} />
            </Field>
            <Field label="Link expires after (days)">
              <Input type="number" min={1} max={90} value={sub.link_days} onChange={(v) => setSub({ link_days: Math.max(1, Number(v) || 30) })} />
            </Field>
          </div>
          <Fold title="E-mail and SMS copy">
            <p className="cr-hint">Placeholders: {'{{dunning.url}}'}, {'{{dunning.amount}}'}, {'{{dunning.product}}'}, {'{{dunning.days_left}}'}, {'{{contact.first_name|}}'}, {'{{location.name}}'}</p>
            {(
              [
                ['email', 'First message'],
                ['reminder', "Reminder"],
                ['final', 'Access paused'],
              ] as const
            ).map(([k, label]) => (
              <div key={k}>
                <Field label={`${label}: Subject`}>
                  <Input value={sub[`${k}_subject`]} onChange={(v) => setSub({ [`${k}_subject`]: v })} maxLength={300} />
                </Field>
                <Field label={`${label}: Message`}>
                  <Textarea value={sub[`${k}_body`]} onChange={(v) => setSub({ [`${k}_body`]: v })} rows={7} />
                </Field>
              </div>
            ))}
            <Field label="SMS-Text">
              <Textarea value={sub.sms_body} onChange={(v) => setSub({ sms_body: v })} rows={3} />
            </Field>
          </Fold>
        </Panel>
        <Panel title="Invoice reminders and dunning" sub="Set stages, fees, and late interest for overdue invoices." tour="dunning-settings-inv" actions={<button className="btn small secondary" onClick={() => reset('inv')}>Reset</button>}>
          <Field label="Sending mode" hint="Start with approval. Nothing is sent until you review it.">
            <Select value={inv.mode} onChange={(v) => setInv({ mode: v })} options={[['off', "Off"], ['approval', 'Require approval'], ['auto', 'Send automatically']]} />
          </Field>
          <div className="cr-form-row">
            <Field label="Minimum days between reminders">
              <Input type="number" min={1} max={60} value={inv.min_gap_days} onChange={(v) => setInv({ min_gap_days: Math.max(1, Number(v) || 7) })} />
            </Field>
            <Field label="Minimum invoice balance (€)" hint="Skip small balances; this uses the remaining unpaid amount">
              <Input inputMode="decimal" value={euroText(inv.min_amount_cents)} onChange={(v) => setInv({ min_amount_cents: parseEuro(v) ?? 0 })} />
            </Field>
          </div>
          <Check checked={inv.sms} onChange={(v) => setInv({ sms: v })} label="Also send SMS notifications" />
          <h4 style={{ margin: '14px 0 8px' }}>Stages</h4>
          {inv.levels.map((l: any, i: number) => (
            <Fold key={l.key} title={`${i + 1}. ${l.label} – ${l.days} days after due date${l.fee_cents ? `, ${money(l.fee_cents)} fee` : ''}`}>
              <Field label="Description">
                <Input value={l.label} onChange={(v) => setLevel(i, { label: v })} maxLength={80} />
              </Field>
              <div className="cr-form-row">
              <Field label="Days after due date">
                  <Input type="number" min={1} max={365} value={l.days} onChange={(v) => setLevel(i, { days: Math.max(1, Number(v) || 1) })} />
                </Field>
              <Field label="Reminder fee (€)">
                  <Input inputMode="decimal" value={euroText(l.fee_cents)} onChange={(v) => setLevel(i, { fee_cents: parseEuro(v) ?? 0 })} />
                </Field>
              <Field label="Payment deadline (days)">
                  <Input type="number" min={1} max={60} value={l.deadline_days} onChange={(v) => setLevel(i, { deadline_days: Math.max(1, Number(v) || 7) })} />
                </Field>
              </div>
              <Field label="Subject">
                <Input value={l.subject} onChange={(v) => setLevel(i, { subject: v })} maxLength={300} />
              </Field>
              <Field label="Message" hint="Placeholders: {{invoice.number}}, {{invoice.total}}, {{invoice.due}}, {{invoice.url}}, {{notice.total}}, {{notice.fee}}, {{notice.prior_fees}}, {{notice.fees}}, {{notice.deadline}}, {{notice.pdf_url}}">
                <Textarea value={l.body} onChange={(v) => setLevel(i, { body: v })} rows={9} />
              </Field>
            </Fold>
          ))}
          <Check checked={inv.carry_fees !== false} onChange={(v) => setInv({ carry_fees: v })} label="Include unpaid fees from earlier reminders" />
          <p className="muted small" style={{ margin: '2px 0 0 24px' }}>The second reminder then includes any unpaid fee from the first reminder. Turn this off if each stage's fee already includes the previous fees.</p>
          <h4 style={{ margin: '14px 0 8px' }}>Late interest (§ 288 BGB)</h4>
          <Check checked={inv.interest.enabled} onChange={(v) => setInv({ interest: { ...inv.interest, enabled: v } })} label="Calculate late interest" />
          {inv.interest.enabled && (
            <>
              <div className="cr-form-row">
                <Field label="Base rate (% p.a.)" hint="Set by the German Federal Bank; changes on January 1 and July 1. Keep this current.">
                  <Input inputMode="decimal" value={String(inv.interest.base_rate)} onChange={(v) => setInv({ interest: { ...inv.interest, base_rate: Number(v.replace(',', '.')) || 0 } })} />
                </Field>
                <Field label="Consumer surcharge (%)" hint="Statutory rate: 5">
                  <Input inputMode="decimal" value={String(inv.interest.b2c_margin)} onChange={(v) => setInv({ interest: { ...inv.interest, b2c_margin: Number(v.replace(',', '.')) || 0 } })} />
                </Field>
                <Field label="Business surcharge (%)" hint="Statutory rate: 9">
                  <Input inputMode="decimal" value={String(inv.interest.b2b_margin)} onChange={(v) => setInv({ interest: { ...inv.interest, b2b_margin: Number(v.replace(',', '.')) || 0 } })} />
                </Field>
              </div>
              <div className="cr-form-row">
                <Field label="Classify customer as">
                  <Select value={inv.interest.customer_type} onChange={(v) => setInv({ interest: { ...inv.interest, customer_type: v } })} options={[['auto', 'Automatically (company on contact = business)'], ['b2c', 'Always consumer'], ['b2b', 'Always business']]} />
                </Field>
                <Field label="Zinsen ab Stufe">
                  <Select value={String(inv.interest.from_level)} onChange={(v) => setInv({ interest: { ...inv.interest, from_level: Number(v) } })} options={inv.levels.map((l: any, i: number) => [String(i + 1), `${i + 1}. ${l.label}`] as [string, string])} />
                </Field>
              </div>
              <div className="cr-form-row">
                <Field label="Business flat fee (€)" hint="§ 288(5) BGB: €40, for business customers only">
                  <Input inputMode="decimal" value={euroText(inv.b2b_flat_fee_cents)} onChange={(v) => setInv({ b2b_flat_fee_cents: parseEuro(v) ?? 0 })} />
                </Field>
                <Field label="Pauschale ab Stufe">
                  <Select value={String(inv.flat_fee_from_level)} onChange={(v) => setInv({ flat_fee_from_level: Number(v) })} options={inv.levels.map((l: any, i: number) => [String(i + 1), `${i + 1}. ${l.label}`] as [string, string])} />
                </Field>
              </div>
            </>
          )}
          <Callout tone="warn">This is not legal advice. Fees and interest must comply with the contract; for consumers, reminder fees are limited to actual costs.</Callout>
        </Panel>
      </div>
      <div className="actions" style={{ marginTop: 14 }}>
        <button className="btn" data-tour="dunning-save" onClick={save}>
          Save settings
        </button>
      </div>
    </>
  );
}

export function Dunning({ tab: tabParam }: { tab?: string }) {
  const [tab, setTab] = useState(['cases', 'invoices', 'billing', 'settings'].includes(tabParam ?? '') ? tabParam! : 'cases');
  const overview = useLoad(() => api.get('/api/dunning/overview'), []);
  const pending = overview.data?.notices.pending ?? 0;
  return (
    <div className="cr cr-dunning">
      <PageHead title="Dunning" sub="Manage failed subscription payments, follow up on overdue invoices, and let customers manage their own subscriptions.">
        <Link to="payment-plans" className="btn secondary">
          Payment plans
        </Link>
      </PageHead>
      <Tabs
        tabs={[
          ['cases', 'Payment failures'],
          ['invoices', `Invoices${pending ? ` (${pending})` : ''}`],
          ['billing', 'Subscriptions'],
          ['settings', "Settings"],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'cases' && <CasesTab overview={overview.data} reloadOverview={overview.reload} />}
      {tab === 'invoices' && <InvoicesTab overview={overview.data} reloadOverview={overview.reload} goSettings={() => setTab('settings')} />}
      {tab === 'billing' && <BillingTab />}
      {tab === 'settings' && <SettingsTab />}
    </div>
  );
}
