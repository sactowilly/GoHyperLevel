import { useState } from 'react';
import { Icon } from '../icons';
import { api } from '../api';
import { Badge, Check, CodeBox, Empty, Field, Input, Modal, Select, Spinner, Stat, Tabs, TagInput, act, confirmAsk, useLoad } from '../ui';
import { Callout, Item, Panel, openAuthed } from './CreatorKit';
import { Tl, dur, phoneText, useCanSettings } from './CallsKit';
import { SortableGrid } from '../sortable/Sortable';

/**
 * “Numbers”: every number in the project, its label, and where it routes (menu, group, person, forwarding, voicemail, AI); buying a
 * number from Twilio (search by country, type, and area code; any address and regulatory bundle requirements are explained here;
 * nothing is bought without a confirmation); tracking numbers per campaign; pools of numbers for the website (dynamic number insertion)
 * with the snippet and the “Calls by source” report. Docs: docs/telephony.md.
 */

const KIND: Record<string, string> = { main: 'Main number', tracking: 'Tracking number', pool: 'Pool number' };
const TYPES: [string, string][] = [
  ['local', 'Local number'],
  ['mobile', 'Mobile number'],
  ['toll_free', 'Toll-free'],
];

// --- one number ----------------------------------------------------------------------------------------------------------------

function NumberDialog({ n, reg, onClose, onSaved }: { n: any; reg: any; onClose: () => void; onSaved: () => void }) {
  const meta = useLoad(() => api.get('/api/telephony/ivr/meta'), []);
  const [s, setS] = useState({ label: n.label as string, kind: n.kind as string, pool_id: (n.pool_id ?? '') as string, source: n.source as string, medium: n.medium as string, campaign: n.campaign as string, route_kind: n.route_kind as string, route_id: n.route_id as string });
  const set = (p: Partial<typeof s>) => setS({ ...s, ...p });
  const save = async () => {
    const body: any = { label: s.label, kind: s.kind, route_kind: s.route_kind, route_id: s.route_kind === 'default' || s.route_kind === 'ai' ? '' : s.route_id };
    if (s.kind === 'pool') body.pool_id = s.pool_id;
    if (s.kind === 'tracking') Object.assign(body, { source: s.source, medium: s.medium, campaign: s.campaign });
    if (await act(() => api.patch(`/api/telephony/registry/${n.id}`, body), "Saved")) {
      onSaved();
      onClose();
    }
  };
  const users: { id: string; name: string }[] = meta.data?.users ?? [];
  return (
    <Modal
      title={`Number ${phoneText(n.number)}`}
      onClose={onClose}
      footer={
        <button className="btn" onClick={save}>
          Save
        </button>
      }
    >
      <Field label="Description" hint="For example, “Main number” or “Fall Google ads.”">
        <Input value={s.label} onChange={(v) => set({ label: v })} maxLength={80} />
      </Field>
      <Field label="Type" hint="A tracking number is dedicated to one campaign (flyer, ad). Pool numbers change on your website for each visitor.">
        <Select value={s.kind} onChange={(v) => set({ kind: v })} options={Object.entries(KIND)} />
      </Field>
      {s.kind === 'tracking' && (
        <div className="cr-form-row">
          <Field label="Source">
          <Input value={s.source} onChange={(v) => set({ source: v })} placeholder="e.g. google" />
          </Field>
          <Field label="Medium">
          <Input value={s.medium} onChange={(v) => set({ medium: v })} placeholder="e.g. cpc, flyer" />
          </Field>
          <Field label="Campaign">
          <Input value={s.campaign} onChange={(v) => set({ campaign: v })} placeholder="e.g. fall-campaign" />
          </Field>
        </div>
      )}
      {s.kind === 'pool' && (
        <Field label="Pool">
          <Select value={s.pool_id} onChange={(v) => set({ pool_id: v })} placeholder="— Select a pool —" options={reg.pools.map((p: any) => [p.id, p.name])} />
        </Field>
      )}
      <Field label="Where should calls to this number go?">
        <Select value={s.route_kind} onChange={(v) => set({ route_kind: v, route_id: '' })} options={reg.route_kinds.map((k: any) => [k.key, k.label])} />
      </Field>
      {s.route_kind === 'ivr' && <Select value={s.route_id} onChange={(v) => set({ route_id: v })} placeholder="— Select a phone menu —" options={reg.flows.map((f: any) => [f.id, f.name])} />}
      {s.route_kind === 'group' && <Select value={s.route_id} onChange={(v) => set({ route_id: v })} placeholder="— Select a group —" options={reg.groups.map((f: any) => [f.id, f.name])} />}
      {s.route_kind === 'user' && <Select value={s.route_id} onChange={(v) => set({ route_id: v })} placeholder="— Select a person —" options={users.map((u) => [u.id, u.name])} />}
      {s.route_kind === 'forward' && <Input value={s.route_id} onChange={(v) => set({ route_id: v })} placeholder="+49…" />}
      {s.route_kind === 'voicemail' && <Input value={s.route_id} onChange={(v) => set({ route_id: v })} placeholder="Mailbox name, e.g. Sales" maxLength={80} />}
      {s.route_kind === 'default' && <p className="muted small">Default routing: forward to your mobile and browser phones during business hours; otherwise use the AI phone agent or voicemail.</p>}
      {s.route_kind === 'user' && <p className="muted small">Rings in this person's browser phone. If it is not open, default routing applies.</p>}
    </Modal>
  );
}

// --- buying --------------------------------------------------------------------------------------------------------------------

function BuyDialog({ reg, onClose, onBought }: { reg: any; onClose: () => void; onBought: () => void }) {
  const [q, setQ] = useState({ country: 'DE', type: 'local', area_code: '', contains: '' });
  const [res, setRes] = useState<any>(null);
  const [price, setPrice] = useState<any>(null);
  const [pick, setPick] = useState<any>(null);
  const [regu, setRegu] = useState<any>(null);
  const [f, setF] = useState({ label: '', kind: 'main', pool_id: '', source: '', medium: '', campaign: '', address_sid: '', bundle_sid: '', confirm: false });
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const search = async () => {
    setBusy(true);
    setPick(null);
    setRegu(null);
    const params = new URLSearchParams({ country: q.country.toUpperCase(), type: q.type, ...(q.area_code ? { area_code: q.area_code } : {}), ...(q.contains ? { contains: q.contains } : {}) });
    const r = await act(() => api.get(`/api/telephony/numbers/search?${params}`));
    if (r) {
      setRes(r);
      api.get(`/api/telephony/numbers/pricing?country=${q.country.toUpperCase()}`).then(setPrice).catch(() => setPrice(null));
    }
    setBusy(false);
  };
  const choose = async (n: any) => {
    setPick(n);
    const r = await act(() => api.get(`/api/telephony/regulatory?country=${n.country || q.country.toUpperCase()}&type=${q.type}`));
    if (r) {
      setRegu(r);
      // The only fitting address / approved bundle is preselected.
      const bundles = r.bundles.filter((b: any) => b.approved);
      setF((x) => ({ ...x, address_sid: r.addresses.length === 1 ? r.addresses[0].sid : x.address_sid, bundle_sid: bundles.length === 1 ? bundles[0].sid : x.bundle_sid }));
    }
  };
  const buy = async () => {
    setBusy(true);
    const r = await act(() => api.post('/api/telephony/numbers/buy', { phone_number: pick.phone_number, country: pick.country, type: q.type, price: price?.pricing?.prices?.[q.type] ? `${price.pricing.prices[q.type]} ${price.pricing.currency}/month` : '', ...f, confirm: true }), 'Number purchased');
    setBusy(false);
    if (r) {
      onBought();
      onClose();
    }
  };
  const monthly = price?.pricing?.prices?.[q.type];
  const needs = res?.rule;
  return (
    <Modal title="Buy a number" wide onClose={onClose}>
      <p className="muted small">The number will be purchased through your Twilio account and will have a monthly fee. Nothing is purchased until you explicitly confirm below.</p>
      <div className="cr-form-row">
        <Field label="Country" hint="Two letters, e.g. US, GB, DE">
          <Input value={q.country} onChange={(v) => setQ({ ...q, country: v.toUpperCase().slice(0, 2) })} maxLength={2} />
        </Field>
        <Field label="Type">
          <Select value={q.type} onChange={(v) => setQ({ ...q, type: v })} options={TYPES} />
        </Field>
          <Field label="Area code" hint="e.g. 30 for Berlin">
          <Input value={q.area_code} onChange={(v) => setQ({ ...q, area_code: v.replace(/\D/g, '') })} inputMode="numeric" />
        </Field>
        <Field label="Contains digits" hint="Digits you'd like, e.g. 777">
          <Input value={q.contains} onChange={(v) => setQ({ ...q, contains: v })} />
        </Field>
      </div>
      <button className="btn" onClick={search} disabled={busy || q.country.length !== 2} data-tour="number-search">
        <Icon name="search" size={14} /> Search numbers
      </button>
      {res && (
        <div style={{ marginTop: 14 }}>
          {needs && <Callout tone="warn">{needs.text}</Callout>}
          {res.numbers.length ? (
            <div className="tl-results" role="listbox" aria-label="Available numbers">
              {res.numbers.map((n: any) => (
                <button key={n.phone_number} type="button" role="option" aria-selected={pick?.phone_number === n.phone_number} className={`tl-result${pick?.phone_number === n.phone_number ? ' on' : ''}`} onClick={() => choose(n)}>
                  <span>
                    <span className="tl-num">{phoneText(n.phone_number)}</span> <span className="muted small">{[n.locality, n.region].filter(Boolean).join(', ')}</span>
                  </span>
                  <span className="cr-line">
                    {n.capabilities.voice && <Badge tone="green">Language</Badge>}
                    {n.capabilities.sms && <Badge>SMS</Badge>}
                    {n.beta && <Badge tone="yellow">Beta</Badge>}
                    {monthly && <span className="small">{monthly} {price.pricing.currency}/month</span>}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <Empty>No numbers match these details. Remove the area code or desired digits and try again.</Empty>
          )}
        </div>
      )}
      {pick && (
        <div style={{ marginTop: 8 }}>
          <h4 style={{ margin: '4px 0 8px' }}>
            Set up {phoneText(pick.phone_number)}
          </h4>
          {!regu ? (
            <Spinner />
          ) : (
            <>
              {(regu.rule?.address || regu.addresses.length > 0) && (
                <Field label="Address" hint={regu.rule?.address && !regu.addresses.length ? 'No address for this country is available in this Twilio account yet.' : 'The address Twilio associates with this number.'}>
                  <Select value={f.address_sid} onChange={(v) => set({ address_sid: v })} placeholder="— None —" options={regu.addresses.map((a: any) => [a.sid, `${a.name || a.street}, ${a.postal_code} ${a.city}${a.verified ? '' : ' (not verified)'}`])} />
                </Field>
              )}
              {(regu.rule?.bundle || regu.bundles.length > 0) && (
                <Field label="Regulatory bundle" hint={regu.bundles.some((b: any) => b.approved) ? 'Only approved bundles can be used to buy numbers.' : 'There is no approved bundle yet. Twilio review usually takes a few business days.'}>
                  <Select value={f.bundle_sid} onChange={(v) => set({ bundle_sid: v })} placeholder="— None —" options={regu.bundles.map((b: any) => [b.sid, `${b.name || b.sid} – ${b.approved ? 'approved' : b.status}`])} />
                </Field>
              )}
              {regu.rule && !regu.ready && (
                <Callout tone="warn">
                  <p>Twilio needs the following before you can continue:</p>
                  <ul>
                    {regu.rule.address && !regu.addresses.length && <li>An address in {regu.country}</li>}
                    {regu.rule.bundle && !regu.bundles.some((b: any) => b.approved) && <li>An approved regulatory bundle</li>}
                  </ul>
                  <p>
                    Create both in the Twilio Console:{' '}
                    <a href={regu.console.addresses} target="_blank" rel="noreferrer noopener">
                      Addresses
                    </a>
                    {' · '}
                    <a href={regu.console.bundles} target="_blank" rel="noreferrer noopener">
                      Regulatory Bundles
                    </a>
                    . Then reopen this dialog.
                  </p>
                </Callout>
              )}
              {regu.problems.length > 0 && <p className="cr-err">{regu.problems.join(' ')}</p>}
            </>
          )}
          <div className="cr-form-row">
            <Field label="Description">
              <Input value={f.label} onChange={(v) => set({ label: v })} maxLength={80} placeholder="e.g. Main number" />
            </Field>
            <Field label="Use as">
              <Select value={f.kind} onChange={(v) => set({ kind: v })} options={Object.entries(KIND)} />
            </Field>
            {f.kind === 'pool' && (
              <Field label="Pool">
                <Select value={f.pool_id} onChange={(v) => set({ pool_id: v })} placeholder="— Select a pool —" options={reg.pools.map((p: any) => [p.id, p.name])} />
              </Field>
            )}
          </div>
          {f.kind === 'tracking' && (
            <div className="cr-form-row">
              <Field label="Source">
                <Input value={f.source} onChange={(v) => set({ source: v })} placeholder="google" />
              </Field>
              <Field label="Medium">
                <Input value={f.medium} onChange={(v) => set({ medium: v })} placeholder="cpc" />
              </Field>
              <Field label="Campaign">
                <Input value={f.campaign} onChange={(v) => set({ campaign: v })} placeholder="herbst-aktion" />
              </Field>
            </div>
          )}
          <Check checked={f.confirm} onChange={(v) => set({ confirm: v })} label={`I am purchasing ${phoneText(pick.phone_number)} through Twilio${monthly ? ` for ${monthly} ${price.pricing.currency} per month` : ' (monthly fee according to Twilio pricing)'}.`} />
          <p>
            <button className="btn" disabled={busy || !f.confirm || (f.kind === 'pool' && !f.pool_id)} onClick={buy} data-tour="number-buy">
              Buy number
            </button>
          </p>
        </div>
      )}
    </Modal>
  );
}

// --- pools (dynamic number insertion) -------------------------------------------------------------------------------------------

function PoolDialog({ initial, reg, onClose, onSaved }: { initial: any | null; reg: any; onClose: () => void; onSaved: () => void }) {
  const [p, setP] = useState<any>(() => (initial ? { ...initial } : { name: '', default_number: '', fallback_number: '', session_minutes: 30, attribution_minutes: 120, sources: [], on_funnels: true, exhausted: 'fallback', selector: '', enabled: true, numbers: [] }));
  const [ids, setIds] = useState<string[]>(() => (initial?.numbers ?? []).map((n: any) => n.id));
  const set = (x: any) => setP({ ...p, ...x });
  const free: any[] = reg.numbers;
  const save = async () => {
    const body = { name: p.name, enabled: p.enabled, default_number: p.default_number, fallback_number: p.fallback_number, session_minutes: p.session_minutes, attribution_minutes: p.attribution_minutes, sources: p.sources, on_funnels: p.on_funnels, exhausted: p.exhausted, selector: p.selector };
    const r = await act(() => (initial ? api.put(`/api/telephony/dni/pools/${initial.id}`, body) : api.post('/api/telephony/dni/pools', body)));
    if (!r) return;
    if (await act(() => api.put(`/api/telephony/dni/pools/${r.id}/numbers`, { number_ids: ids }), "Saved")) {
      onSaved();
      onClose();
    }
  };
  return (
    <Modal
      title={initial ? `Pool: ${initial.name}` : 'New number pool'}
      wide
      onClose={onClose}
      footer={
        <button className="btn" disabled={!p.name.trim()} onClick={save}>
          Save
        </button>
      }
    >
      <p className="muted small">
        A pool swaps the phone number on your website based on a visitor's source. Calls are attributed to the campaign. More numbers in the pool let more visitors see a dedicated number at the same time.
      </p>
      <div className="cr-form-row">
        <Field label="Name">
          <Input value={p.name} onChange={(v) => set({ name: v })} maxLength={80} placeholder="e.g. Website" />
        </Field>
        <Field label="Number as it appears on the website" hint="Enter it exactly as written on the page. It will be replaced.">
          <Input value={p.default_number} onChange={(v) => set({ default_number: v })} placeholder="030 123456" />
        </Field>
        <Field label="Fallback number" hint="Used when no pool number is available (calls are counted as “unknown source”).">
          <Input value={p.fallback_number} onChange={(v) => set({ fallback_number: v })} placeholder="optional" />
        </Field>
      </div>
      <Field label="Swap numbers only for these sources" hint="Leave blank to apply to all visitors from a campaign or search engine. Examples: google/cpc, facebook, newsletter.">
        <TagInput value={p.sources} onChange={(v) => set({ sources: v })} placeholder="Source + Enter" />
      </Field>
      <div className="cr-form-row">
        <Field label="Visitor session (minutes)" hint="How long a number is assigned to a visitor.">
          <Input type="number" min={5} max={240} value={p.session_minutes} onChange={(v) => set({ session_minutes: Number(v) })} />
        </Field>
        <Field label="Call attribution window (minutes)" hint="How long after leaving the page a call is still attributed to the visitor.">
          <Input type="number" min={0} max={1440} value={p.attribution_minutes} onChange={(v) => set({ attribution_minutes: Number(v) })} />
        </Field>
        <Field label="When all numbers are in use">
          <Select value={p.exhausted} onChange={(v) => set({ exhausted: v })} options={[['fallback', 'Show fallback number'], ['oldest', 'Reuse oldest number']]} />
        </Field>
      </div>
      <Field label="Only within this area (optional CSS selector)" hint="For example, header or .contact. Leave blank to apply to the entire page.">
        <Input value={p.selector} onChange={(v) => set({ selector: v })} placeholder="optional" />
      </Field>
      <Check checked={p.on_funnels} onChange={(v) => set({ on_funnels: v })} label="Automatically add to this project's funnel and landing pages" />
      <Check checked={p.enabled} onChange={(v) => set({ enabled: v })} label="Pool is enabled" />
      <h4 style={{ margin: '14px 0 8px' }}>Numbers in pool</h4>
      {free.length ? (
        <div className="cr-lines">
          {free.map((n: any) => (
            <Check key={n.id} checked={ids.includes(n.id)} onChange={(on) => setIds(on ? [...ids, n.id] : ids.filter((x) => x !== n.id))} label={<span><span className="tl-num">{phoneText(n.number)}</span> <span className="muted small">{n.label}</span></span>} />
          ))}
        </div>
      ) : (
        <p className="muted">No numbers yet. Buy numbers with the “Pool number” type first.</p>
      )}
    </Modal>
  );
}

function Pools({ reg, reload }: { reg: any; reload: () => void }) {
  const list = useLoad(() => api.get<any[]>('/api/telephony/dni/pools'), []);
  const [edit, setEdit] = useState<any | 'new' | null>(null);
  const done = () => (void list.reload(), reload());
  if (!list.data) return <Spinner />;
  return (
    <>
      <Panel
        title="Website number pools"
        sub="Visitors see a number based on their source. Calls are attributed to a campaign, ad, or search term."
        wide
        tour="dni-pools"
        actions={
          <button className="btn" onClick={() => setEdit('new')}>
            <Icon name="plus" size={14} /> New pool
          </button>
        }
      >
        {list.data.length ? (
          <div className="cr-list">
            {list.data.map((p) => (
              <Item
                key={p.id}
                onClick={() => setEdit(p)}
                side={
                  <>
                    {!p.enabled && <Badge>off</Badge>}
                    <Badge tone="blue">{p.numbers.length} number{p.numbers.length === 1 ? '' : 's'}</Badge>
                    <button
                      className="icon-btn"
                      aria-label={`Delete ${p.name}`}
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (confirmAsk(`Delete pool “${p.name}”? The numbers will remain as tracking numbers.`) && (await act(() => api.del(`/api/telephony/dni/pools/${p.id}`), "Deleted"))) done();
                      }}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </>
                }
              >
                <strong>{p.name}</strong>
                <div className="cr-sub">
                  Replaces “{p.default_number || '–'}” · {p.sessions_active} active visitors · {p.calls_30d} calls (30 days)
                </div>
                <div className="cr-sub">
                  <CodeBox text={p.snippet} />
                </div>
              </Item>
            ))}
          </div>
        ) : (
          <Empty>No pools yet. Create a pool, buy pool numbers, and add the snippet to your website.</Empty>
        )}
        <p className="muted small" style={{ marginTop: 10 }}>
          Add the snippet to your website's <code>&lt;head&gt;</code>. It is automatically added to this project's funnels and landing pages unless disabled above. Visitors without a campaign source will continue to see the default number.
        </p>
      </Panel>
      {edit && <PoolDialog initial={edit === 'new' ? null : edit} reg={reg} onClose={() => setEdit(null)} onSaved={done} />}
    </>
  );
}

// --- report --------------------------------------------------------------------------------------------------------------------

function Report() {
  const [group, setGroup] = useState('source');
  const rep = useLoad(() => api.get(`/api/telephony/tracking/report?group=${group}`), [group]);
  const d = rep.data;
  return (
    <Panel
      title="Calls by source"
      sub={d ? `${d.from} to ${d.to}` : "Last 30 days"}
      wide
      tour="tracking-report"
      actions={
        <button className="btn secondary" onClick={() => openAuthed(`/api/telephony/tracking/report.csv?group=${group}`, 'calls-by-source.csv')}>
          <Icon name="download" size={14} /> CSV
        </button>
      }
    >
      <Tabs
        tabs={[
          ['source', "Source"],
          ['campaign', "Campaign"],
          ['number', "Number"],
        ]}
        value={group}
        onChange={setGroup}
      />
      {!d ? (
        <Spinner />
      ) : d.rows.length ? (
        <>
          <SortableGrid id="calls-numbers.stats" className="stats" style={{ margin: '12px 0' }}>
            <Stat label="Calls" value={d.totals.calls} sub={`${d.totals.answered} answered · ${d.totals.missed} missed`} />
            <Stat label="Visitors with a dedicated number" value={d.totals.visits} />
          </SortableGrid>
          <div className="table-wrap">
            <table className="tl-report">
              <thead>
                <tr>
                  <th>{group === 'number' ? "Number" : group === 'campaign' ? 'Source / medium / campaign' : "Source"}</th>
                  <th className="n">Calls</th>
                  <th className="n">Answered</th>
                  <th className="n">Missed</th>
                  <th className="n">Avg. duration</th>
                  <th className="n">Callers</th>
                </tr>
              </thead>
              <tbody>
                {d.rows.map((r: any) => (
                  <tr key={r.key}>
                    <td>{r.label}</td>
                    <td className="n">{r.calls}</td>
                    <td className="n">{r.answered}</td>
                    <td className="n">{r.missed}</td>
                    <td className="n">{dur(r.avg_duration)}</td>
                    <td className="n">{r.callers}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <Empty>No calls with a known source yet. They will appear when someone calls a tracking or pool number.</Empty>
      )}
    </Panel>
  );
}

// --- page ----------------------------------------------------------------------------------------------------------------------

export function CallsNumbers() {
  const can = useCanSettings();
  const reg = useLoad(() => api.get('/api/telephony/registry'), []);
  const [edit, setEdit] = useState<any>(null);
  const [buy, setBuy] = useState(false);
  if (!can) return <Empty>The agency or members with access to settings can manage numbers.</Empty>;
  if (!reg.data) return reg.error ? <Empty>{reg.error}</Empty> : <Spinner />;
  const r = reg.data;
  const release = async (n: any) => {
    if (!confirmAsk(`Release ${phoneText(n.number)} back to Twilio? This number cannot be recovered afterward.`)) return;
    if (await act(() => api.post(`/api/telephony/numbers/${n.id}/release`, { confirm: true }), 'Number released')) void reg.reload();
  };
  return (
    <Tl name="numbers">
      {!r.ready && (
        <Callout tone="warn">
          Telephony is not set up yet. Add your Account SID and Auth Token under Settings → Telephony before buying or assigning numbers.
        </Callout>
      )}
      <div className="cr-panels">
        <Panel
          title="Phone numbers"
          sub="Each number routes to a phone menu, group, person, mobile phone, or the default call flow."
          wide
          tour="number-list"
          actions={
            <button className="btn" onClick={() => setBuy(true)} disabled={!r.ready}>
              <Icon name="plus" size={14} /> Buy number
            </button>
          }
        >
          {r.numbers.length ? (
            <div className="cr-list">
              {r.numbers.map((n: any) => (
                <Item
                  key={n.id}
                  onClick={() => setEdit(n)}
                  side={
                    <>
                      <Badge tone={n.kind === 'main' ? 'blue' : 'purple'}>{KIND[n.kind] ?? n.kind}</Badge>
                      {n.calls_30d > 0 && <Badge>{n.calls_30d} calls / 30 days</Badge>}
                      {n.managed && (
                        <button className="icon-btn" aria-label={`Release ${n.number}`} title="Release to Twilio" onClick={(e) => (e.stopPropagation(), void release(n))}>
                          <Icon name="trash" size={16} />
                        </button>
                      )}
                    </>
                  }
                >
                  <span className="tl-num">{phoneText(n.number)}</span> {n.label && <span className="muted">{n.label}</span>}
                  <div className="cr-sub">
                    {n.route_kind === 'default' ? 'Default call flow' : `${r.route_kinds.find((k: any) => k.key === n.route_kind)?.label ?? n.route_kind}${n.route_label ? `: ${n.route_label}` : ''}`}
                    {n.kind === 'tracking' && (n.source || n.campaign) && ` · Campaign ${[n.source, n.medium, n.campaign].filter(Boolean).join(' / ')}`}
                    {n.price && ` · ${n.price}`}
                  </div>
                </Item>
              ))}
            </div>
          ) : (
            <Empty>No numbers yet. Add your Twilio numbers in Telephony settings or buy one here.</Empty>
          )}
          {r.released.length > 0 && (
            <p className="muted small" style={{ marginTop: 10 }}>
              Released: {r.released.map((n: any) => phoneText(n.number)).join(', ')}
            </p>
          )}
        </Panel>
        <Pools reg={r} reload={() => void reg.reload()} />
        <Report />
      </div>
      {edit && <NumberDialog n={edit} reg={r} onClose={() => setEdit(null)} onSaved={() => void reg.reload()} />}
      {buy && <BuyDialog reg={r} onClose={() => setBuy(false)} onBought={() => void reg.reload()} />}
    </Tl>
  );
}
