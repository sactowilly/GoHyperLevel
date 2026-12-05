import { useState } from 'react';
import { ago, api, d } from '../api';
import { Badge, Check, Empty, Field, Input, Link, Modal, Select, Spinner, TagInput, Textarea, act, confirmAsk, useLoad } from '../ui';
import { ImagePicker, MarkdownEditor } from './ContentKit';
import { useCourses } from './Courses';
import { CopyField, NumberField, Sec, StatusBadge, Sub, euro, fromLocalInput, run } from './CommunityParts';

/**
 * Community → Beitritt: the public page (/c/<adresse>), tiers (free, monthly/yearly, lifetime, trial), questions, approval, requests,
 * memberships, invite links and discount codes. Server side: modules/community-pages.ts.
 */

const BILL: Record<string, string> = { free: 'Free', month: 'Monthly', year: 'Yearly', once: 'One-time' };
const ACCESS: Record<string, string> = { all: 'Everyone in the member area', courses: 'Participants in selected courses', tags: 'Contacts with selected tags', join: 'Join through the community page' };

export function JoinTab({ group, onChange }: { group: any; onChange: () => void }) {
  const j = useLoad(() => api.get<any>(`/api/community/groups/${group.id}/join`), [group.id]);
  const [sub, setSub] = useState('page');
  if (j.error) return <Empty>{j.error}</Empty>;
  if (!j.data) return <Spinner />;
  const data = j.data;
  const pending = (data.counts.pending ?? 0) + (data.counts.awaiting_payment ?? 0);
  const reload = () => {
    void j.reload();
    onChange();
  };
  return (
    <div className="cma" data-tour="community-join">
      {data.access_mode !== 'join' && (
        <div className="cma-note" role="note">
          <strong>Members currently join through: {ACCESS[data.access_mode] ?? data.access_mode}.</strong> The join page, tiers, payments, and approvals take effect only after you switch access to “Join through the community page.” Current members will remain free members.
          <div className="cma-actions">
            <button
              className="btn"
              onClick={async () => {
                if (!(await confirmAsk('Switch access to “Join through the community page”? Existing group members will remain free members.'))) return;
                await run(() => api.put(`/api/community/groups/${group.id}/join/page`, { enabled: data.page?.enabled ?? false, set_access_join: true }), 'Access updated', reload);
              }}
            >
              Switch now
            </button>
          </div>
        </div>
      )}
      <Sub
        value={sub}
        onChange={setSub}
        tabs={[
          ['page', 'Public page'],
          ['tiers', `Tiers (${data.tiers.length})`],
          ['requests', `Anfragen${pending ? ` (${pending})` : ''}`],
          ['members', 'Mitgliedschaften'],
          ['invites', 'Einladungs-Links'],
          ['coupons', 'Rabattcodes'],
        ]}
      />
      {sub === 'page' && <PageForm group={group} data={data} onSaved={reload} />}
      {sub === 'tiers' && <Tiers group={group} data={data} onSaved={reload} />}
      {sub === 'requests' && <Requests group={group} onDone={reload} />}
      {sub === 'members' && <Memberships group={group} data={data} onDone={reload} />}
      {sub === 'invites' && <Invites group={group} data={data} />}
      {sub === 'coupons' && <Coupons group={group} data={data} />}
    </div>
  );
}

// --- page ---------------------------------------------------------------------------------------------------------------------
function PageForm({ group, data, onSaved }: { group: any; data: any; onSaved: () => void }) {
  const p = data.page;
  const [f, setF] = useState<any>(() => ({
    enabled: !!p?.enabled,
    slug: p?.slug ?? group.slug ?? '',
    tagline: p?.tagline ?? '',
    about: p?.about ?? '',
    video_url: p?.video_url ?? '',
    cover_image: p?.cover_image ?? '',
    approval: !!p?.approval,
    show_member_count: p ? !!p.show_member_count : true,
    show_admins: p ? !!p.show_admins : true,
    discoverable: !!p?.discoverable,
    indexable: p ? !!p.indexable : true,
    category: p?.category ?? '',
    seo_title: p?.seo_title ?? '',
    seo_description: p?.seo_description ?? '',
    terms_url: p?.terms_url ?? '',
    privacy_url: p?.privacy_url ?? '',
    consent_text: p?.consent_text ?? '',
    success_text: p?.success_text ?? '',
    stripe_promo: !!p?.stripe_promo,
    questions: p?.questions ?? [],
  }));
  const set = (patch: any) => setF((x: any) => ({ ...x, ...patch }));
  const q = (i: number, patch: any) => set({ questions: f.questions.map((x: any, n: number) => (n === i ? { ...x, ...patch } : x)) });
  const save = () => run(() => api.put(`/api/community/groups/${group.id}/join/page`, f), "Saved", onSaved);
  const url = data.url ?? `${location.origin}/c/${f.slug || '…'}`;
  return (
    <div className="cma-grid">
      <Sec title="Page" lead="This is the page prospective members see without signing in. It includes a cover image or video, description, prices, and a join form.">
        <Check checked={f.enabled} onChange={(v) => set({ enabled: v })} label="Public page is available" />
        <Field label="Address" hint="Use lowercase letters, numbers, and hyphens only.">
          <Input value={f.slug} onChange={(v) => set({ slug: v })} placeholder="mein-club" />
        </Field>
        {p && f.enabled && <CopyField value={url} label="Page link" />}
        <Field label="Short description (one line)">
          <Input value={f.tagline} maxLength={140} onChange={(v) => set({ tagline: v })} placeholder="e.g. Grow faster together" />
        </Field>
        <Field label="Titelbild">
          <ImagePicker value={f.cover_image} onChange={(v) => set({ cover_image: v })} />
        </Field>
        <Field label="Video (YouTube, Vimeo, Loom, or MP4 link)">
          <Input value={f.video_url} onChange={(v) => set({ video_url: v })} placeholder="https://www.youtube.com/watch?v=…" />
        </Field>
        <Field label="About (Markdown)">
          <MarkdownEditor value={f.about} onChange={(v) => set({ about: v })} rows={10} label="About (Markdown)" />
        </Field>
        <div className="cma-actions">
          <button className="btn" onClick={save}>
            Save
          </button>
          {p && f.enabled && (
            <a className="btn secondary" href={url} target="_blank" rel="noreferrer">
              View page ↗
            </a>
          )}
        </div>
      </Sec>
      <Sec title="Joining" lead="Choose who can join, what information you collect, and how you protect your group.">
        <Check checked={f.approval} onChange={(v) => set({ approval: v })} label="Require approval for requests (queue under “Requests”)" />
        <Check checked={f.show_member_count} onChange={(v) => set({ show_member_count: v })} label="Show member count" />
        <Check checked={f.show_admins} onChange={(v) => set({ show_admins: v })} label="Show admins and moderators" />
        <Check checked={f.stripe_promo} onChange={(v) => set({ stripe_promo: v })} label="Allow discount codes directly in Stripe Checkout" />
        <h4 style={{ margin: '14px 0 4px' }}>Questions during signup (up to 3)</h4>
        <p className="muted small" style={{ marginTop: 0 }}>
          Answers appear on the contact as custom fields and in the request.
        </p>
        {f.questions.map((x: any, i: number) => (
          <div key={x.id ?? i} className="row" style={{ alignItems: 'center', marginBottom: 8 }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <Input value={x.label} maxLength={150} onChange={(v) => q(i, { label: v })} placeholder="e.g. What is your goal?" aria-label={`Question ${i + 1}`} />
            </div>
            <Check checked={!!x.required} onChange={(v) => q(i, { required: v })} label="Required" />
            <button className="btn secondary small" onClick={() => set({ questions: f.questions.filter((_: any, n: number) => n !== i) })} aria-label={`Remove question ${i + 1}`}>
              ✕
            </button>
          </div>
        ))}
        {f.questions.length < 3 && (
          <button className="btn secondary" onClick={() => set({ questions: [...f.questions, { id: '', label: '', required: false, field_key: '' }] })}>
            + Add question
          </button>
        )}
        <Field label="Consent text (join checkbox)">
          <Input value={f.consent_text} onChange={(v) => set({ consent_text: v })} placeholder="e.g. I would like to receive updates by email." />
        </Field>
        <div className="cma-two">
          <Field label="Terms and conditions link">
            <Input value={f.terms_url} onChange={(v) => set({ terms_url: v })} placeholder="https://…" />
          </Field>
          <Field label="Privacy policy link">
            <Input value={f.privacy_url} onChange={(v) => set({ privacy_url: v })} placeholder="https://…" />
          </Field>
        </div>
        <Field label="Message after joining">
          <Input value={f.success_text} onChange={(v) => set({ success_text: v })} placeholder="e.g. Welcome! Check your inbox." />
        </Field>
        <div className="cma-actions">
          <button className="btn" onClick={save}>
            Save
          </button>
        </div>
      </Sec>
      <Sec title="Search and directory" lead="The page includes a title, description, preview image, and structured data for Google and social networks.">
        <Check checked={f.indexable} onChange={(v) => set({ indexable: v })} label="Allow search engines to index this page" />
        <Field label="Search result title" hint={`${f.seo_title.length}/70`}>
          <Input value={f.seo_title} maxLength={70} onChange={(v) => set({ seo_title: v })} placeholder={`${group.name} – Community`} />
        </Field>
        <Field label="Search result description" hint={`${f.seo_description.length}/160`}>
          <Textarea rows={3} value={f.seo_description} onChange={(v) => set({ seo_description: v.slice(0, 160) })} />
        </Field>
        <Check checked={f.discoverable} onChange={(v) => set({ discoverable: v })} label={<>Show in the public directory (<a href={data.discovery_url} target="_blank" rel="noreferrer">/communities</a>)</>} />
        {f.discoverable && (
          <Field label="Directory category">
            <Input value={f.category} maxLength={40} onChange={(v) => set({ category: v })} placeholder="e.g. Business, Fitness, Art" />
          </Field>
        )}
        <div className="cma-actions">
          <button className="btn" onClick={save}>
            Save
          </button>
        </div>
      </Sec>
    </div>
  );
}

// --- tiers --------------------------------------------------------------------------------------------------------------------
function Tiers({ group, data, onSaved }: { group: any; data: any; onSaved: () => void }) {
  const [edit, setEdit] = useState<any>(null);
  return (
    <>
      {!data.stripe.connected && data.tiers.some((t: any) => !t.prices.free) && (
        <div className="cma-note">
          Stripe is not connected yet. Paid tiers can be purchased after you add your Stripe key under Settings → Payments.
        </div>
      )}
      <div className="cma-grid">
        {data.tiers.map((t: any) => (
          <Sec
            key={t.id}
            title={t.name}
            right={
              <>
                {t.highlight ? <Badge tone="purple">Recommended</Badge> : null} {!t.active && <Badge>Off</Badge>}
              </>
            }
            lead={t.description || undefined}
          >
            <div className="cma-chips" style={{ marginBottom: 8 }}>
              {t.billings.map((b: string) => (
                <Badge key={b} tone="blue">
                  {b === 'free' ? 'Free' : `${BILL[b]}: ${t.prices[b]?.text ?? ''}`}
                </Badge>
              ))}
              {t.trial_days > 0 && <Badge tone="green">{t.trial_days}-day trial</Badge>}
            </div>
            <div className="muted small">
              {t.members} members{t.course_ids.length ? ` · ${t.course_ids.length} course(s)` : ''}
              {t.grace_days ? ` · ${t.grace_days} grace days for payment issues` : ''}
            </div>
            <div className="cma-actions">
              <button className="btn secondary" onClick={() => setEdit(t)}>
                Edit
              </button>
            </div>
          </Sec>
        ))}
        <Sec title="New tier" lead="A tier provides access at its own price: free, monthly or yearly (with a trial), or a one-time lifetime payment. Prices come from your products.">
          <button className="btn" onClick={() => setEdit({ name: '', description: '', features: [], course_ids: [], tags: [], active: 1, highlight: 0, grace_days: 0, trial_days: 0, product_id: '', annual_product_id: '' })}>
            + Create tier
          </button>
        </Sec>
      </div>
      {edit && <TierEditor group={group} data={data} tier={edit} onClose={() => setEdit(null)} onDone={() => (setEdit(null), onSaved())} />}
    </>
  );
}

function TierEditor({ group, data, tier, onClose, onDone }: { group: any; data: any; tier: any; onClose: () => void; onDone: () => void }) {
  const courses = useCourses();
  const [f, setF] = useState<any>({ ...tier, product_id: tier.product_id ?? '', annual_product_id: tier.annual_product_id ?? '', features: tier.features ?? [], course_ids: tier.course_ids ?? [], tags: tier.tags ?? [] });
  const set = (patch: any) => setF((x: any) => ({ ...x, ...patch }));
  const rec = (kind: string) => data.products.filter((p: any) => p.price_cents > 0 && (kind === 'one' ? !p.recurring : p.recurring === kind));
  const save = async () => {
    const body = { name: f.name, description: f.description, features: f.features, course_ids: f.course_ids, tags: f.tags, active: f.active ? 1 : 0, highlight: f.highlight ? 1 : 0, grace_days: f.grace_days || 0, trial_days: f.trial_days || 0, product_id: f.product_id || null, annual_product_id: f.annual_product_id || null };
    if (await act(() => (tier.id ? api.patch(`/api/community/tiers/${tier.id}`, body) : api.post(`/api/community/groups/${group.id}/tiers`, body)), "Saved")) onDone();
  };
  const del = async () => {
    if (await confirmAsk(`Delete the “${tier.name}” tier?`)) if (await act(() => api.del(`/api/community/tiers/${tier.id}`), 'Deleted')) onDone();
  };
  const productLine = (p: any) => `${p.name} – ${euro(p.price_cents, p.currency)}${p.recurring === 'month' ? ' / month' : p.recurring === 'year' ? ' / year' : ''}`;
  return (
    <Modal
      title={tier.id ? `Tier “${tier.name}”` : 'New tier'}
      onClose={onClose}
      wide
      footer={
        <>
          {tier.id && (
            <button className="btn danger" onClick={del}>
              Delete
            </button>
          )}
          <button className="btn" onClick={save} disabled={!f.name.trim()}>
            Save
          </button>
        </>
      }
    >
      <div className="cma">
        <Field label="Name">
          <Input value={f.name} onChange={(v) => set({ name: v })} placeholder="e.g. Pro" autoFocus />
        </Field>
        <Field label="Description (one line)">
          <Input value={f.description} onChange={(v) => set({ description: v })} />
        </Field>
        <Field label="Benefits (one per line, up to 8)">
          <Textarea rows={4} value={(f.features as string[]).join('\n')} onChange={(v) => set({ features: v.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 8) })} />
        </Field>
        <h4 style={{ margin: '6px 0 0' }}>Price</h4>
        <p className="muted small" style={{ margin: 0 }}>
          Without a product, the tier is free. Create a product under Sales → Products (monthly, yearly, or one-time billing).
        </p>
        <div className="cma-two">
          <Field label="Product (monthly or one-time)">
            <Select value={f.product_id} onChange={(v) => set({ product_id: v })} placeholder="Free" options={[...rec('month'), ...rec('one')].map((p: any) => [p.id, productLine(p)])} />
          </Field>
          <Field label="Yearly option (optional)">
            <Select value={f.annual_product_id} onChange={(v) => set({ annual_product_id: v })} placeholder="None" options={rec('year').map((p: any) => [p.id, productLine(p)])} />
          </Field>
        </div>
        <div className="cma-two">
          <NumberField label="Free trial (days)" min={0} max={90} value={f.trial_days} onChange={(v) => set({ trial_days: v ?? 0 })} hint="Available for monthly or yearly billing only." />
          <NumberField label="Grace period for payment issues (days)" min={0} max={30} value={f.grace_days} onChange={(v) => set({ grace_days: v ?? 0 })} hint="How long access remains available after a failed payment." />
        </div>
        <Field label="Grants access to these courses">
          <div className="cma-chips">
            {(courses.data ?? []).map((c: any) => (
              <label key={c.id} className={`cma-chip${f.course_ids.includes(c.id) ? ' on' : ''}`}>
                <input type="checkbox" checked={f.course_ids.includes(c.id)} onChange={(e) => set({ course_ids: e.target.checked ? [...f.course_ids, c.id] : f.course_ids.filter((x: string) => x !== c.id) })} /> {c.title}
              </label>
            ))}
            {!courses.data?.length && <span className="muted small">No courses yet.</span>}
          </div>
        </Field>
        <Field label="Tags for members of this tier">
          <TagInput value={f.tags} onChange={(v) => set({ tags: v })} />
        </Field>
        <Check checked={!!f.highlight} onChange={(v) => set({ highlight: v ? 1 : 0 })} label="Highlight as “Recommended”" />
        <Check checked={!!f.active} onChange={(v) => set({ active: v ? 1 : 0 })} label="Offer on the page" />
      </div>
    </Modal>
  );
}

// --- requests & memberships ---------------------------------------------------------------------------------------------------------
function Requests({ group, onDone }: { group: any; onDone: () => void }) {
  const list = useLoad(() => api.get<any[]>(`/api/community/groups/${group.id}/memberships?status=pending,awaiting_payment&limit=200`), [group.id]);
  const [reject, setReject] = useState<any>(null);
  const [note, setNote] = useState('');
  const act1 = async (m: any, body: any, ok: string) => (await run(() => api.patch(`/api/community/memberships/${m.id}`, body), ok, () => (void list.reload(), onDone())));
  if (!list.data) return <Spinner />;
  return (
    <>
      {list.data.length ? (
        <div className="cma-sec">
          <ul className="cma-list">
            {list.data.map((m) => (
              <li key={m.id}>
                <div className="grow">
                  <div>
                    <strong>{m.name || m.email}</strong> <span className="muted small">{m.email}</span> <StatusBadge status={m.status} />
                  </div>
                  <div className="muted small">
                    Tier {m.tier_name || '–'} · requested {ago(m.requested_at)}
                    {m.coupon_code ? ` · Code ${m.coupon_code}` : ''}
                    {m.invite ? ` · invite “${m.invite}”` : ''}
                  </div>
                  {m.answers?.map((a: any) => (
                    <div key={a.question} className="small">
                      <span className="muted">{a.question}</span> → {a.answer}
                    </div>
                  ))}
                </div>
                {m.status === 'pending' ? (
                  <>
                    <button className="btn" onClick={() => act1(m, { action: 'approve' }, "Approved")}>
                      Approve
                    </button>
                    <button className="btn secondary" onClick={() => (setNote(''), setReject(m))}>
                      Reject
                    </button>
                  </>
                ) : (
                  <span className="muted small">awaiting payment</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <Empty>No pending requests. New requests appear here when someone submits the join page and you have enabled “Require approval for requests.”</Empty>
      )}
      {reject && (
        <Modal
          title={`Reject request from ${reject.name || reject.email}`}
          onClose={() => setReject(null)}
          footer={
            <button
              className="btn danger"
              onClick={async () => {
                if (await act1(reject, { action: 'reject', note }, 'Rejected')) setReject(null);
              }}
            >
              Reject
            </button>
          }
        >
          <Field label="Note to the person (optional, included with the email)">
            <Textarea rows={3} value={note} onChange={setNote} autoFocus />
          </Field>
        </Modal>
      )}
    </>
  );
}

function Memberships({ group, data, onDone }: { group: any; data: any; onDone: () => void }) {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const list = useLoad(() => api.get<any[]>(`/api/community/groups/${group.id}/memberships?limit=300${status ? `&status=${status}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`), [group.id, status, q]);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ email: '', name: '', tier_id: '' });
  const patch = (m: any, body: any, ok: string) => run(() => api.patch(`/api/community/memberships/${m.id}`, body), ok, () => (void list.reload(), onDone()));
  return (
    <>
      <div className="row" style={{ alignItems: 'center', marginBottom: 12 }}>
        <div style={{ width: 240 }}>
          <Input value={q} onChange={setQ} placeholder="Name or email …" />
        </div>
        <div style={{ width: 220 }}>
          <Select value={status} onChange={setStatus} placeholder="All statuses" options={Object.entries(data.counts).map(([k, n]) => [k, `${k === 'active' ? 'Active' : k === 'trialing' ? 'Trial' : k === 'past_due' ? 'Payment due' : k === 'canceled' ? 'Ended' : k === 'rejected' ? 'Rejected' : k === 'pending' ? 'Awaiting approval' : 'Awaiting payment'} (${n})`])} />
        </div>
        <button className="btn" onClick={() => setAdding(true)}>
          + Add person
        </button>
      </div>
      {!list.data ? (
        <Spinner />
      ) : list.data.length ? (
        <div className="table-wrap">
          <table className="t cma-table">
            <thead>
              <tr>
                <th>Person</th>
                <th>Tier</th>
                <th>Status</th>
                <th>Since</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.data.map((m) => (
                <tr key={m.id}>
                  <td>
                    <Link to={`contacts/${m.contact_id}`}>{m.name || m.email}</Link>
                    <div className="muted small">{m.email}</div>
                  </td>
                  <td>
                    <Select value={m.tier_id ?? ''} onChange={(v) => v && patch(m, { action: 'tier', tier_id: v }, "Stage changed")} options={data.tiers.map((t: any) => [t.id, t.name])} placeholder="–" />
                  </td>
                  <td>
                    <StatusBadge status={m.status} />
                    {m.trial_ends_at && m.status === 'trialing' && <div className="muted small">to {d(m.trial_ends_at)}</div>}
                    {m.left_reason && m.status === 'canceled' && <div className="muted small">{m.left_reason}</div>}
                  </td>
                  <td className="muted">{d(m.joined_at ?? m.requested_at)}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {['active', 'trialing', 'past_due'].includes(m.status) ? (
                      <button className="btn small ghost" onClick={async () => (await confirmAsk(`Remove ${m.name || m.email} from the community?`)) && patch(m, { action: 'end' }, 'Access ended')}>
                        End
                      </button>
                    ) : m.status === 'canceled' ? (
                      <button className="btn small secondary" onClick={() => patch(m, { action: 'reactivate' }, 'Reactivated')}>
                        Restore access
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No memberships.</Empty>
      )}
      {adding && (
        <Modal
          title="Add person"
          onClose={() => setAdding(false)}
          footer={
            <button
              className="btn"
              disabled={!form.email.includes('@')}
              onClick={async () => {
                if (await act(() => api.post(`/api/community/groups/${group.id}/memberships`, { email: form.email, name: form.name, tier_id: form.tier_id || undefined }), "Added")) {
                  setAdding(false);
                  void list.reload();
                  onDone();
                }
              }}
            >
              Add
            </button>
          }
        >
          <p className="muted" style={{ marginTop: 0 }}>
            This person will become a free member immediately, without approval, and receive an email with a link to the community.
          </p>
          <Field label="Email address">
            <Input type="email" value={form.email} onChange={(v) => setForm({ ...form, email: v })} autoFocus />
          </Field>
          <Field label="Name (optional)">
            <Input value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
          </Field>
          <Field label="Tier">
            <Select value={form.tier_id} onChange={(v) => setForm({ ...form, tier_id: v })} placeholder="First active tier" options={data.tiers.map((t: any) => [t.id, t.name])} />
          </Field>
        </Modal>
      )}
    </>
  );
}

// --- invites ------------------------------------------------------------------------------------------------------------------------
function Invites({ group, data }: { group: any; data: any }) {
  const list = useLoad(() => api.get<any[]>(`/api/community/groups/${group.id}/invites`), [group.id]);
  const [f, setF] = useState<any>({ label: '', tier_id: '', skip_approval: false, trial_days: '', max_uses: '', expires_at: '' });
  const create = () =>
    run(
      () => api.post(`/api/community/groups/${group.id}/invites`, { label: f.label, tier_id: f.tier_id || null, skip_approval: f.skip_approval, trial_days: f.trial_days === '' ? null : Number(f.trial_days), max_uses: f.max_uses === '' ? null : Number(f.max_uses), expires_at: f.expires_at ? fromLocalInput(f.expires_at) : null }),
      "Link created",
      () => (setF({ label: '', tier_id: '', skip_approval: false, trial_days: '', max_uses: '', expires_at: '' }), void list.reload()),
    );
  return (
    <div className="cma-grid">
      <Sec title="New invite link" lead="Each link tracks who joined through it and whether they paid, making it useful for partners, newsletters, or social media posts.">
        <Field label="Label (only visible to you)">
          <Input value={f.label} onChange={(v) => setF({ ...f, label: v })} placeholder="e.g. Instagram bio" />
        </Field>
        <Field label="Tier">
          <Select value={f.tier_id} onChange={(v) => setF({ ...f, tier_id: v })} placeholder="As selected on the page" options={data.tiers.map((t: any) => [t.id, t.name])} />
        </Field>
        <div className="cma-two">
          <NumberField label="Custom trial period (days)" min={0} max={365} value={f.trial_days === '' ? null : Number(f.trial_days)} onChange={(v) => setF({ ...f, trial_days: v ?? '' })} />
          <NumberField label="Maximum uses" min={1} value={f.max_uses === '' ? null : Number(f.max_uses)} onChange={(v) => setF({ ...f, max_uses: v ?? '' })} />
        </div>
        <Field label="Expires (optional)">
          <Input type="datetime-local" value={f.expires_at} onChange={(v) => setF({ ...f, expires_at: v })} />
        </Field>
        <Check checked={f.skip_approval} onChange={(v) => setF({ ...f, skip_approval: v })} label="Skip approval" />
        <div className="cma-actions">
          <button className="btn" onClick={create}>
            Create link
          </button>
        </div>
      </Sec>
      <Sec title="Your links">
        {!list.data ? (
          <Spinner />
        ) : list.data.length ? (
          <ul className="cma-list">
            {list.data.map((i) => (
              <li key={i.id} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <div className="row" style={{ alignItems: 'center' }}>
                  <div className="grow">
                    <strong>{i.label || i.code}</strong> {!i.active && <Badge>Off</Badge>}
                    <div className="muted small">
                      {i.members} members{i.pending ? ` · ${i.pending} pending` : ''}
                      {i.max_uses ? ` · ${i.uses}/${i.max_uses} used` : ''}
                      {i.expires_at ? ` · until ${d(i.expires_at)}` : ''}
                    </div>
                  </div>
                  <button className="btn small secondary" onClick={() => run(() => api.patch(`/api/community/invites/${i.id}`, { active: !i.active }), i.active ? 'Turned off' : 'Turned on', () => void list.reload())}>
                    {i.active ? 'Turn off' : 'Turn on'}
                  </button>
                  <button className="btn small ghost" aria-label="Delete link" onClick={async () => (await confirmAsk('Delete this link?')) && run(() => api.del(`/api/community/invites/${i.id}`), 'Deleted', () => void list.reload())}>
                    ✕
                  </button>
                </div>
                {i.url && <CopyField value={i.url} label="Link" />}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No links yet.</p>
        )}
      </Sec>
    </div>
  );
}

// --- discount codes --------------------------------------------------------------------------------------------------------------------
function Coupons({ group, data }: { group: any; data: any }) {
  const list = useLoad(() => api.get<any[]>(`/api/community/groups/${group.id}/coupons`), [group.id]);
  const blank = { code: '', label: '', kind: 'percent', value: '20', duration: 'once', months: '3', max_uses: '', expires_at: '', tier_id: '' };
  const [f, setF] = useState<any>(blank);
  const create = () =>
    run(
      () =>
        api.post(`/api/community/groups/${group.id}/coupons`, {
          code: f.code,
          label: f.label,
          kind: f.kind,
          ...(f.kind === 'percent' ? { percent_off: Number(f.value) } : { amount_off_cents: Math.round(Number(String(f.value).replace(',', '.')) * 100) }),
          duration: f.duration,
          months: Number(f.months),
          max_uses: f.max_uses === '' ? null : Number(f.max_uses),
          expires_at: f.expires_at ? fromLocalInput(f.expires_at) : null,
          tier_id: f.tier_id || null,
        }),
      'Code created',
      () => (setF(blank), void list.reload()),
    );
  return (
    <div className="cma-grid">
      <Sec title="New discount code" lead="Applies to paid tiers with monthly or yearly billing. The discount is applied at Stripe Checkout.">
        {!data.stripe.connected && <div className="cma-note">Stripe is not connected yet. Discount codes work only with Stripe.</div>}
        <div className="cma-two">
          <Field label="Code">
            <Input value={f.code} onChange={(v) => setF({ ...f, code: v.toUpperCase() })} placeholder="WILLKOMMEN20" />
          </Field>
          <Field label="Label (optional)">
            <Input value={f.label} onChange={(v) => setF({ ...f, label: v })} />
          </Field>
        </div>
        <div className="cma-two">
          <Field label="Discount">
            <Select value={f.kind} onChange={(v) => setF({ ...f, kind: v })} options={[['percent', 'Percent'], ['amount', 'Amount in euros']]} />
          </Field>
          <Field label={f.kind === 'percent' ? "Percent" : 'Euro'}>
            <Input value={f.value} onChange={(v) => setF({ ...f, value: v })} inputMode="decimal" />
          </Field>
        </div>
        <div className="cma-two">
          <Field label="Duration">
            <Select value={f.duration} onChange={(v) => setF({ ...f, duration: v })} options={[['once', 'First payment only'], ['repeating', 'Multiple months'], ['forever', 'Forever']]} />
          </Field>
          {f.duration === 'repeating' && <NumberField label="Months" min={1} max={36} value={Number(f.months)} onChange={(v) => setF({ ...f, months: String(v ?? 3) })} />}
        </div>
        <div className="cma-two">
          <NumberField label="Maximum uses" min={1} value={f.max_uses === '' ? null : Number(f.max_uses)} onChange={(v) => setF({ ...f, max_uses: v ?? '' })} />
          <Field label="Expires (optional)">
            <Input type="datetime-local" value={f.expires_at} onChange={(v) => setF({ ...f, expires_at: v })} />
          </Field>
        </div>
        <Field label="Only for this tier">
          <Select value={f.tier_id} onChange={(v) => setF({ ...f, tier_id: v })} placeholder="All paid tiers" options={data.tiers.filter((t: any) => !t.prices.free).map((t: any) => [t.id, t.name])} />
        </Field>
        <div className="cma-actions">
          <button className="btn" onClick={create} disabled={!f.code.trim()}>
            Create code
          </button>
        </div>
      </Sec>
      <Sec title="Your codes">
        {!list.data ? (
          <Spinner />
        ) : list.data.length ? (
          <ul className="cma-list">
            {list.data.map((c) => (
              <li key={c.id}>
                <div className="grow">
                  <div>
                    <strong className="cma-mono">{c.code}</strong> {!c.active && <Badge>Off</Badge>}
                  </div>
                  <div className="muted small">
                    {c.text} · {c.uses}
                    {c.max_uses ? `/${c.max_uses}` : ''} used{c.expires_at ? ` · until ${d(c.expires_at)}` : ''}
                  </div>
                </div>
                <button className="btn small secondary" onClick={() => run(() => api.patch(`/api/community/coupons/${c.id}`, { active: !c.active }), c.active ? 'Turned off' : 'Turned on', () => void list.reload())}>
                  {c.active ? 'Turn off' : 'Turn on'}
                </button>
                <button className="btn small ghost" aria-label="Delete code" onClick={async () => (await confirmAsk(`Delete code ${c.code}?`)) && run(() => api.del(`/api/community/coupons/${c.id}`), 'Deleted', () => void list.reload())}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No codes yet.</p>
        )}
      </Sec>
    </div>
  );
}

