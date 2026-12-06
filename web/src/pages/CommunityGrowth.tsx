import { useState } from 'react';
import { api, dt } from '../api';
import { Badge, Check, Empty, Field, Input, Link, Select, Spinner, Textarea, act, confirmAsk, useLoad } from '../ui';
import { MarkdownEditor } from './ContentKit';
import { CopyField, NumberField, Sec, Sub, fromLocalInput, run } from './CommunityParts';

/**
 * Community → Growth: member welcome messages and posts, an onboarding checklist, segmented email and push broadcasts,
 * and the member referral program. Server logic: modules/community-growth.ts.
 */

export function GrowthTab({ group, onChange }: { group: any; onChange: () => void }) {
  const [sub, setSub] = useState('welcome');
  return (
    <div className="cma" data-tour="community-growth">
      <Sub
        value={sub}
        onChange={setSub}
        tabs={[
          ['welcome', "Welcome"],
          ['broadcast', 'Broadcasts'],
          ['partner', 'Referral program'],
        ]}
      />
      {sub === 'welcome' && <Welcome group={group} />}
      {sub === 'broadcast' && <Broadcast group={group} />}
      {sub === 'partner' && <Partner group={group} onChange={onChange} />}
    </div>
  );
}

const KINDS: [string, string][] = [
  ['profile', 'Complete profile (photo or text)'],
  ['intro', 'Introduce yourself (post)'],
  ['post', 'Write a post'],
  ['comment', 'Comment on a post'],
  ['like', 'Like a post'],
  ['challenge', 'Join a challenge'],
  ['start_here', 'Read the “Start here” post'],
  ['custom', 'Custom item (member checks it off)'],
];

function Welcome({ group }: { group: any }) {
  const ext = useLoad(() => api.get<any>(`/api/community/groups/${group.id}/ext`), [group.id]);
  const posts = useLoad(() => api.get<any[]>(`/api/community/groups/${group.id}/posts?limit=100`), [group.id]);
  const [f, setF] = useState<any>(null);
  if (ext.data && !f) setF({ welcome: structuredClone(ext.data.welcome), start_here: { ...ext.data.start_here } });
  if (!f) return <Spinner />;
  const w = f.welcome;
  const setW = (path: 'dm' | 'post' | 'checklist', patch: any) => setF({ ...f, welcome: { ...w, [path]: { ...w[path], ...patch } } });
  const save = () => run(() => api.put(`/api/community/groups/${group.id}/ext`, f), "Saved");
  const items: any[] = w.checklist.items;
  const setItems = (next: any[]) => setW('checklist', { items: next });
  return (
    <div className="cma-grid">
      <Sec title="Welcome message" lead="Every new member receives a private message in the community inbox, with a notification and a push alert when allowed. Replies appear under “Messages.”">
        <Check checked={w.dm.enabled} onChange={(v) => setW('dm', { enabled: v })} label="Send a welcome message to new members" />
        <Field label="Sender" hint="For example, your first name. Leave blank to use “Team.”">
          <Input value={w.dm.sender} maxLength={60} onChange={(v) => setW('dm', { sender: v })} placeholder="Team" />
        </Field>
        <Field label="Text" hint="Platzhalter: {{name}}, {{first_name}}, {{group}}">
          <Textarea rows={5} value={w.dm.text} onChange={(v) => setW('dm', { text: v })} />
        </Field>
        <div className="cma-actions">
          <button className="btn" onClick={save}>
            Save
          </button>
        </div>
      </Sec>
      <Sec title="Welcome post" lead="A post from the team that mentions each new member so they can receive their first replies from the group.">
        <Check checked={w.post.enabled} onChange={(v) => setW('post', { enabled: v })} label="Create a post for each new member" />
        <Field label="Channel">
          <Select value={w.post.channel_id} onChange={(v) => setW('post', { channel_id: v })} placeholder="First available channel" options={(group.channels ?? []).filter((c: any) => !c.admin_only).map((c: any) => [c.id, c.name])} />
        </Field>
        <Field label="Title">
          <Input value={w.post.title} onChange={(v) => setW('post', { title: v })} />
        </Field>
        <Field label="Text" hint="Placeholders: {{name}}, {{mention}} (mentions the member), {{group}}">
          <Textarea rows={4} value={w.post.body} onChange={(v) => setW('post', { body: v })} />
        </Field>
        <div className="cma-actions">
          <button className="btn" onClick={save}>
            Save
          </button>
        </div>
      </Sec>
      <Sec title="“Start here” post" lead="A post shown at the top of every member’s feed until they have read it. Pin it for visibility.">
        <Field label="Post">
          <Select value={f.start_here.post_id} onChange={(v) => setF({ ...f, start_here: { ...f.start_here, post_id: v } })} placeholder="None" options={(posts.data ?? []).map((p: any) => [p.id, `${p.pinned ? '📌 ' : ''}${p.title || p.body.slice(0, 40)}`])} />
        </Field>
        <Field label="Card heading">
          <Input value={f.start_here.label} maxLength={40} onChange={(v) => setF({ ...f, start_here: { ...f.start_here, label: v } })} />
        </Field>
        <div className="cma-actions">
          <button className="btn" onClick={save}>
            Save
          </button>
        </div>
      </Sec>
      <Sec title="Getting started checklist" lead="The “Getting started” checklist appears in the feed. Items are checked off automatically as members complete them.">
        <Check checked={w.checklist.enabled} onChange={(v) => setW('checklist', { enabled: v })} label="Show the checklist to new members" />
        <NumberField label="Show for … days after joining" min={1} max={365} value={w.checklist.days} onChange={(v) => setW('checklist', { days: v ?? 30 })} />
        <ul className="cma-list">
          {items.map((it, i) => (
            <li key={it.id ?? i}>
              <div className="grow">
                <Input value={it.label} maxLength={120} onChange={(v) => setItems(items.map((x, n) => (n === i ? { ...x, label: v } : x)))} aria-label={`Item ${i + 1}`} />
                <div style={{ marginTop: 6 }}>
                  <Select value={it.kind} onChange={(v) => setItems(items.map((x, n) => (n === i ? { ...x, kind: v } : x)))} options={KINDS} />
                </div>
              </div>
              <button className="btn small ghost" aria-label={`Remove item ${i + 1}`} onClick={() => setItems(items.filter((_, n) => n !== i))}>
                ✕
              </button>
            </li>
          ))}
        </ul>
        {items.length < 8 && (
          <button className="btn secondary" onClick={() => setItems([...items, { id: `punkt${items.length + 1}${Math.random().toString(36).slice(2, 5)}`, label: '', kind: 'custom' }])}>
            + Add item
          </button>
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

function Broadcast({ group }: { group: any }) {
  const tiers = useLoad(() => api.get<any>(`/api/community/groups/${group.id}/join`), [group.id]);
  const hist = useLoad(() => api.get<any>(`/api/community/groups/${group.id}/broadcasts`), [group.id]);
  const blank = { subject: '', body: '', channels: ['email', 'bell'] as string[], tier_ids: [] as string[], min_level: '', active_days: '', inactive_days: '', scheduled_at: '' };
  const [f, setF] = useState<any>(blank);
  const [count, setCount] = useState<any>(null);
  const segment = () => ({
    ...(f.tier_ids.length ? { tier_ids: f.tier_ids } : {}),
    ...(f.min_level ? { min_level: Number(f.min_level) } : {}),
    ...(f.active_days ? { active_days: Number(f.active_days) } : {}),
    ...(f.inactive_days ? { inactive_days: Number(f.inactive_days) } : {}),
  });
  const has = (c: string) => f.channels.includes(c);
  const toggle = (c: string) => setF({ ...f, channels: has(c) ? f.channels.filter((x: string) => x !== c) : [...f.channels, c] });
  const preview = async () => setCount(await act(() => api.post(`/api/community/groups/${group.id}/broadcasts/preview`, { segment: segment() })));
  const send = async () => {
    const n = (await api.post<any>(`/api/community/groups/${group.id}/broadcasts/preview`, { segment: segment() }).catch(() => null)) ?? null;
    if (!(await confirmAsk(`Broadcast${f.scheduled_at ? ' schedule' : ' send now'}?${n ? ` It will reach ${n.members} members${has('email') ? ` (${n.email} by email)` : ''}.` : ''}`))) return;
    await run(() => api.post(`/api/community/groups/${group.id}/broadcasts`, { subject: f.subject, body: f.body, channels: f.channels, segment: segment(), scheduled_at: f.scheduled_at ? fromLocalInput(f.scheduled_at) : undefined }), f.scheduled_at ? "Scheduled" : "Sent", () => (setF(blank), setCount(null), void hist.reload()));
  };
  return (
    <div className="cma-grid">
      <Sec title="New broadcast" lead="Send a message to all members or a segment by email through your campaigns, as a mobile push notification, and in the community bell.">
        <Field label="Subject">
          <Input value={f.subject} maxLength={140} onChange={(v) => setF({ ...f, subject: v })} placeholder="For example, A new course is here" />
        </Field>
        <Field label="Text (Markdown)">
          <MarkdownEditor value={f.body} onChange={(v) => setF({ ...f, body: v })} rows={9} />
        </Field>
        <Field label="Delivery channels">
          <div className="cma-chips">
            {[['email', 'Email'], ['push', 'Mobile push'], ['bell', 'Community bell']].map(([k, l]) => (
              <label key={k} className={`cma-chip${has(k) ? ' on' : ''}`}>
                <input type="checkbox" checked={has(k)} onChange={() => toggle(k)} /> {l}
              </label>
            ))}
          </div>
        </Field>
        <h4 style={{ margin: '8px 0 0' }}>Recipients</h4>
        <p className="muted small" style={{ margin: '0 0 6px' }}>
          If you do not select a segment, all members receive the message. Blocked members are excluded.
        </p>
        {(tiers.data?.tiers ?? []).length > 1 && (
          <Field label="Only these tiers">
            <div className="cma-chips">
              {tiers.data.tiers.map((t: any) => (
                <label key={t.id} className={`cma-chip${f.tier_ids.includes(t.id) ? ' on' : ''}`}>
                  <input type="checkbox" checked={f.tier_ids.includes(t.id)} onChange={(e) => setF({ ...f, tier_ids: e.target.checked ? [...f.tier_ids, t.id] : f.tier_ids.filter((x: string) => x !== t.id) })} /> {t.name}
                </label>
              ))}
            </div>
          </Field>
        )}
        <div className="cma-two">
          <NumberField label="Minimum level" min={1} value={f.min_level === '' ? null : Number(f.min_level)} onChange={(v) => setF({ ...f, min_level: v ?? '' })} />
          <NumberField label="Active within the last … days" min={1} value={f.active_days === '' ? null : Number(f.active_days)} onChange={(v) => setF({ ...f, active_days: v ?? '' })} />
          <NumberField label="Inactive for … days" min={1} value={f.inactive_days === '' ? null : Number(f.inactive_days)} onChange={(v) => setF({ ...f, inactive_days: v ?? '' })} hint="For re-engagement" />
        </div>
        <Field label="Schedule for later (optional)">
          <Input type="datetime-local" value={f.scheduled_at} onChange={(v) => setF({ ...f, scheduled_at: v })} />
        </Field>
        {count && (
          <div className="cma-note info" role="status">
            Reaches <strong>{count.members}</strong> members — {count.email} by email, {count.push} by push notification.
          </div>
        )}
        <div className="cma-actions">
          <button className="btn secondary" onClick={preview}>
            Count recipients
          </button>
          <button className="btn" onClick={send} disabled={!f.subject.trim() || !f.body.trim() || !f.channels.length}>
            {f.scheduled_at ? "Schedule" : "Send"}
          </button>
        </div>
      </Sec>
        <Sec title="Broadcast history">
        {!hist.data ? (
          <Spinner />
        ) : hist.data.broadcasts.length ? (
          <ul className="cma-list">
            {hist.data.broadcasts.map((b: any) => (
              <li key={b.id}>
                <div className="grow">
                  <div>
                    <strong>{b.subject}</strong> <Badge tone={b.status === 'sent' ? 'green' : b.status === 'scheduled' ? 'yellow' : 'gray'}>{b.status === 'sent' ? "Sent" : b.status === 'scheduled' ? 'Scheduled' : 'Cancelled'}</Badge>
                  </div>
                  <div className="muted small">
                    {b.status === 'scheduled' ? `for ${dt(b.scheduled_at)}` : dt(b.sent_at ?? b.created_at)} · {b.recipients} recipients · {b.channels.map((c: string) => hist.data.channels[c]).join(', ')}
                    {b.push_devices ? ` · ${b.push_devices} devices` : ''}
                  </div>
                </div>
                {b.status === 'scheduled' && (
                  <button className="btn small secondary" onClick={() => run(() => api.del(`/api/community/broadcasts/${b.id}`), 'Cancelled', () => void hist.reload())}>
                    Cancel
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No broadcasts sent yet.</p>
        )}
      </Sec>
    </div>
  );
}

function Partner({ group, onChange }: { group: any; onChange: () => void }) {
  const r = useLoad(() => api.get<any>(`/api/community/groups/${group.id}/affiliate`), [group.id]);
  const [pid, setPid] = useState<string | null>(null);
  const [point, setPoint] = useState(true);
  if (!r.data) return <Spinner />;
  const cur = pid ?? r.data.program?.id ?? '';
  return (
    <div className="cma-grid">
      <Sec title="Member referrals" lead="Connect the community to a referral program. Members get a personal link in their member area, and you pay a commission when someone joins and makes a purchase. Billing and payouts work like they do for other partners.">
        {r.data.programs.length ? (
          <>
            <Field label="Referral program">
              <Select value={cur} onChange={setPid} placeholder="None (referrals disabled)" options={r.data.programs.filter((p: any) => p.active).map((p: any) => [p.id, `${p.name} – ${p.commission_type === 'fixed' ? `${(p.commission_value / 100).toFixed(2)} €` : `${p.commission_value} %`}`])} />
            </Field>
            <Check checked={point} onChange={setPoint} label={<>Program links point to the public page <span className="muted">({r.data.landing_url})</span></>} />
            <div className="cma-actions">
              <button className="btn" onClick={() => run(() => api.put(`/api/community/groups/${group.id}/affiliate`, { program_id: cur, point_links: point }), "Saved", () => (void r.reload(), onChange()))}>
                Save
              </button>
              <Link to="affiliates" className="btn secondary">
                Manage referral programs
              </Link>
            </div>
          </>
        ) : (
          <Empty action={<Link to="affiliates" className="btn">Create a program</Link>}>No referral program exists yet. Create one (commission, cookie duration, payout), then return here.</Empty>
        )}
      </Sec>
      {r.data.program && (
        <Sec title="What members see">
          <p style={{ marginTop: 0 }}>
            The member area shows a <strong>🤝 Referrals</strong> tab. Members select “Become a partner” to get a personal link and track clicks, sign-ups, sales, and commissions.
          </p>
          <ul className="muted small">
            <li>{r.data.program.affiliates} partners in the program</li>
            <li>Commissions, approval, and payouts: Sales → Partners</li>
          </ul>
          <CopyField value={r.data.program.signup_url} label="Program sign-up page (outside the community)" />
        </Sec>
      )}
    </div>
  );
}

