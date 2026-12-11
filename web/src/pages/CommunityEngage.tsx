import { useState } from 'react';
import { api, d, dt } from '../api';
import { Badge, Check, Empty, Field, Input, Modal, Select, Spinner, Textarea, act, confirmAsk, useLoad } from '../ui';
import { MarkdownEditor } from './ContentKit';
import { MemberPick, NumberField, Sec, Sub, run } from './CommunityParts';

/**
 * Community → Engagement: badges (manual or rule-based), perks and channels that open with a level or tier, challenges with daily
 * check-ins, live calls with a Jitsi room, and points (what earns them, monthly reset, archive). Server side:
 * modules/community-gamify.ts, community-challenges.ts and community-live.ts.
 */

export function EngageTab({ group, onChange }: { group: any; onChange: () => void }) {
  const [sub, setSub] = useState('badges');
  return (
    <div className="cma" data-tour="community-engage">
      <Sub
        value={sub}
        onChange={setSub}
        tabs={[
          ['badges', "Badges"],
          ['perks', 'Perks & unlocks'],
          ['challenges', 'Challenges'],
          ['live', 'Live calls'],
          ['points', 'Points & leaderboard'],
        ]}
      />
      {sub === 'badges' && <Badges group={group} />}
      {sub === 'perks' && <Perks group={group} />}
      {sub === 'challenges' && <Challenges group={group} />}
      {sub === 'live' && <Live group={group} onChange={onChange} />}
      {sub === 'points' && <Points group={group} />}
    </div>
  );
}

// --- badges -------------------------------------------------------------------------------------------------------------------
function Badges({ group }: { group: any }) {
  const r = useLoad(() => api.get<any>(`/api/community/groups/${group.id}/badges`), [group.id]);
  const [edit, setEdit] = useState<any>(null);
  const [award, setAward] = useState<any>(null);
  if (!r.data) return <Spinner />;
  return (
    <>
      <div className="cma-grid">
        {r.data.badges.map((b: any) => (
          <Sec key={b.id} title={`${b.emoji || '🏅'} ${b.name}`} lead={b.description || undefined}>
            <div className="cma-chips">
              <Badge tone={b.rule.type === 'manual' ? 'gray' : 'blue'}>{b.rule.type === 'manual' ? 'Manual' : `${r.data.rules[b.rule.type]}: ${b.rule.value}`}</Badge>
              {b.points > 0 && <Badge tone="green">+{b.points} points</Badge>}
              <Badge>{b.awarded} awarded</Badge>
            </div>
            <div className="cma-actions">
              <button className="btn secondary" onClick={() => setEdit(b)}>
                Edit
              </button>
              <button className="btn" onClick={() => setAward(b)}>
                Award
              </button>
            </div>
          </Sec>
        ))}
        <Sec title="New badge" lead="Badges appear on members’ profiles. Award them manually or let members earn them by meeting a rule, such as 10 posts or 30 consecutive active days.">
          <button className="btn" onClick={() => setEdit({ name: '', emoji: '🏅', color: '', description: '', points: 0, rule: { type: 'manual', value: 0 } })}>
            + Create badge
          </button>
          {r.data.badges.some((b: any) => b.rule.type !== 'manual') && (
            <div className="cma-actions">
              <button className="btn secondary" onClick={() => run(() => api.post(`/api/community/groups/${group.id}/badges/evaluate`), "Checked", () => void r.reload())}>
                Check rules for everyone now
              </button>
            </div>
          )}
        </Sec>
      </div>
      {edit && <BadgeEditor group={group} badge={edit} rules={r.data.rules} onClose={() => setEdit(null)} onDone={() => (setEdit(null), void r.reload())} />}
      {award && <AwardModal group={group} badge={award} onClose={() => setAward(null)} onDone={() => void r.reload()} />}
    </>
  );
}

function BadgeEditor({ group, badge, rules, onClose, onDone }: { group: any; badge: any; rules: Record<string, string>; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState<any>({ ...badge, rule: { ...badge.rule } });
  const [preview, setPreview] = useState<number | null>(null);
  const set = (patch: any) => setF((x: any) => ({ ...x, ...patch }));
  const body = { name: f.name, description: f.description, emoji: f.emoji, color: f.color, points: f.points || 0, rule: f.rule };
  const showPreview = async () => {
    const r = await act(() => api.get<any>(`/api/community/groups/${group.id}/badges/preview?type=${f.rule.type}&value=${f.rule.value}`));
    if (r) setPreview(r.qualifying);
  };
  return (
    <Modal
      title={badge.id ? `Badge “${badge.name}”` : 'New badge'}
      onClose={onClose}
      footer={
        <>
          {badge.id && (
            <button className="btn danger" onClick={async () => (await confirmAsk(`Delete badge “${badge.name}”? It will be removed from every member.`)) && (await act(() => api.del(`/api/community/badges/${badge.id}`), "Deleted")) && onDone()}>
              Delete
            </button>
          )}
          <button className="btn" disabled={!f.name.trim()} onClick={async () => (await act(() => (badge.id ? api.patch(`/api/community/badges/${badge.id}`, body) : api.post(`/api/community/groups/${group.id}/badges`, body)), "Saved")) && onDone()}>
            Save
          </button>
        </>
      }
    >
      <div className="cma">
        <div className="cma-two">
          <Field label="Name">
            <Input value={f.name} maxLength={60} onChange={(v) => set({ name: v })} autoFocus />
          </Field>
          <Field label="Symbol (Emoji)">
            <Input value={f.emoji} maxLength={4} onChange={(v) => set({ emoji: v })} />
          </Field>
        </div>
        <Field label="Description">
          <Input value={f.description} maxLength={300} onChange={(v) => set({ description: v })} placeholder="e.g. Here from day one" />
        </Field>
        <div className="cma-two">
        <Field label="Color (optional)">
            <Input type="color" value={f.color || '#2563eb'} onChange={(v) => set({ color: v })} />
          </Field>
          <NumberField label="Bonuspunkte" min={0} max={1000} value={f.points} onChange={(v) => set({ points: v ?? 0 })} />
        </div>
        <Field label="How can members earn it?">
          <Select value={f.rule.type} onChange={(v) => (set({ rule: { type: v, value: v === 'manual' ? 0 : f.rule.value || 1 } }), setPreview(null))} options={Object.entries(rules)} />
        </Field>
        {f.rule.type !== 'manual' && (
          <>
            <NumberField label="Threshold" min={1} value={f.rule.value} onChange={(v) => (set({ rule: { ...f.rule, value: v ?? 1 } }), setPreview(null))} />
            <div className="cma-actions" style={{ marginTop: 0 }}>
              <button className="btn secondary" onClick={showPreview}>
                Who qualifies already?
              </button>
              {preview !== null && <span>{preview} Members</span>}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

function AwardModal({ group, badge, onClose, onDone }: { group: any; badge: any; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const awards = useLoad(() => api.get<any[]>(`/api/community/badges/${badge.id}/awards`), [badge.id]);
  const give = async (m: any) => {
    const r = await act(() => api.post<any>(`/api/community/badges/${badge.id}/award`, { contact_id: m.contact_id, reason }));
    if (r) {
      void awards.reload();
      onDone();
    }
  };
  return (
      <Modal title={`Award “${badge.name}”`} onClose={onClose} wide>
      <div className="cma">
        <Field label="Reason (optional, visible only to you)">
          <Input value={reason} onChange={setReason} />
        </Field>
        <MemberPick group={group} onPick={give} />
        <h4 style={{ margin: '8px 0 0' }}>Already awarded ({awards.data?.length ?? 0})</h4>
        <ul className="cma-list">
          {(awards.data ?? []).map((a) => (
            <li key={a.contact_id}>
              <div className="grow">
                <strong>{a.name}</strong>
                <div className="muted small">
                  {d(a.awarded_at)}
                  {a.awarded_by ? ` · ${a.awarded_by}` : " · automatically"}
                  {a.reason ? ` · ${a.reason}` : ''}
                </div>
              </div>
              <button className="btn small ghost" onClick={async () => (await act(() => api.del(`/api/community/badges/${badge.id}/award/${a.contact_id}`), 'Award revoked')) && (void awards.reload(), onDone())}>
                Revoke
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}

// --- perks and unlocks ------------------------------------------------------------------------------------------------------------------
const PERK_KINDS: [string, string][] = [['coupon', 'Coupon code'], ['file', 'Download'], ['link', 'Link'], ['text', 'Text']];

function Perks({ group }: { group: any }) {
  const unlocks = useLoad(() => api.get<any[]>(`/api/community/groups/${group.id}/unlocks`), [group.id]);
  const rules = useLoad(() => api.get<any[]>(`/api/community/groups/${group.id}/channel-rules`), [group.id]);
  const join = useLoad(() => api.get<any>(`/api/community/groups/${group.id}/join`), [group.id]);
  const [edit, setEdit] = useState<any>(null);
  if (!unlocks.data || !rules.data) return <Spinner />;
  const tiers: any[] = join.data?.tiers ?? [];
  const saveRule = (c: any, patch: any) => run(() => api.put(`/api/community/channels/${c.channel_id}/rules`, { min_level: c.min_level, tier_ids: c.tier_ids, ...patch }), "Saved", () => void rules.reload());
  return (
    <>
      <div className="cma-grid">
        <Sec title="Unlocks by level" lead="Set up courses under Settings → Levels. Add coupon codes, downloads, links, and text here, and control access to locked channels on the right.">
          <ul className="cma-list">
            {unlocks.data.map((l) => (
              <li key={l.level} style={{ alignItems: 'flex-start' }}>
                <div className="grow">
                  <strong>
                    Level {l.level}: {l.name}
                  </strong>{' '}
                  <span className="muted small">at {l.points} points</span>
                  {l.courses.map((c: string) => (
                    <div key={c} className="small">
                      🎓 Course: {c}
                    </div>
                  ))}
                  {l.channels.map((c: string) => (
                    <div key={c} className="small">
                      💬 Channel: {c}
                    </div>
                  ))}
                  {l.perks.map((p: any) => (
                    <div key={p.id} className="small">
                      <button className="btn small ghost" style={{ minHeight: 36 }} onClick={() => setEdit(p)}>
                        {p.kind === 'coupon' ? '🎟️' : p.kind === 'file' ? '📥' : p.kind === 'link' ? '🔗' : '📝'} {p.title}
                      </button>
                    </div>
                  ))}
                </div>
                <button className="btn small secondary" onClick={() => setEdit({ kind: 'coupon', level: l.level, title: '', body: '', note: '' })}>
                  + Add perk
                </button>
              </li>
            ))}
          </ul>
        </Sec>
        <Sec title="Unlock channels" lead="A channel can open at a certain level or only for selected tiers. Members who cannot access it yet will see why. The team and moderators can see all channels.">
          {rules.data.length ? (
            <ul className="cma-list">
              {rules.data.map((c) => (
                <li key={c.channel_id} style={{ alignItems: 'flex-start' }}>
                  <div className="grow">
                    <strong>
                      {c.emoji} {c.name}
                    </strong>
                    {c.admin_only && <span className="muted small"> · Team only</span>}
                    {tiers.length > 1 && (
                      <div className="cma-chips" style={{ marginTop: 6 }}>
                        {tiers.map((t) => (
                          <label key={t.id} className={`cma-chip${c.tier_ids.includes(t.id) ? ' on' : ''}`}>
                            <input type="checkbox" checked={c.tier_ids.includes(t.id)} onChange={(e) => saveRule(c, { tier_ids: e.target.checked ? [...c.tier_ids, t.id] : c.tier_ids.filter((x: string) => x !== t.id) })} /> {t.name}
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                  <div style={{ width: 150 }}>
                    <Select value={String(c.min_level)} onChange={(v) => saveRule(c, { min_level: Number(v) })} options={unlocks.data!.map((l) => [String(l.level), l.level === 1 ? 'From the start' : `From level ${l.level}`])} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">This group has no channels yet.</p>
          )}
        </Sec>
      </div>
      {edit && <PerkEditor group={group} perk={edit} levels={unlocks.data} onClose={() => setEdit(null)} onDone={() => (setEdit(null), void unlocks.reload())} />}
    </>
  );
}

function PerkEditor({ group, perk, levels, onClose, onDone }: { group: any; perk: any; levels: any[]; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState<any>({ ...perk });
  const [file, setFile] = useState<{ name: string; data: string } | null>(null);
  const set = (patch: any) => setF((x: any) => ({ ...x, ...patch }));
  const pick = (el: HTMLInputElement) => {
    const fl = el.files?.[0];
    if (!fl) return;
    if (fl.size > 8 * 1024 * 1024) return void alert('The file is larger than 8 MB.');
    const rd = new FileReader();
    rd.onload = () => setFile({ name: fl.name, data: String(rd.result) });
    rd.readAsDataURL(fl);
  };
  const save = async () => {
    const body: any = { kind: f.kind, level: f.level, title: f.title, body: f.body, note: f.note };
    if (f.kind === 'file' && file) body.file = file;
    const r = await act(async () => {
      if (!perk.id) return api.post(`/api/community/groups/${group.id}/perks`, body);
      const x = await api.patch(`/api/community/perks/${perk.id}`, body);
      if (f.kind === 'file' && file) await api.put(`/api/community/perks/${perk.id}/file`, file);
      return x;
    }, "Saved");
    if (r) onDone();
  };
  return (
    <Modal
      title={perk.id ? `Perk “${perk.title}”` : 'New perk'}
      onClose={onClose}
      footer={
        <>
          {perk.id && (
            <button className="btn danger" onClick={async () => (await confirmAsk('Delete this perk?')) && (await act(() => api.del(`/api/community/perks/${perk.id}`), "Deleted")) && onDone()}>
              Delete
            </button>
          )}
          <button className="btn" disabled={!f.title.trim() || (f.kind !== 'file' && !f.body?.trim() && !perk.id)} onClick={save}>
            Save
          </button>
        </>
      }
    >
      <div className="cma">
        <div className="cma-two">
          <Field label="Type">
            <Select value={f.kind} onChange={(v) => set({ kind: v })} options={PERK_KINDS} />
          </Field>
          <Field label="Unlocked at">
            <Select value={String(f.level)} onChange={(v) => set({ level: Number(v) })} options={levels.map((l) => [String(l.level), `Level ${l.level}: ${l.name}`])} />
          </Field>
        </div>
        <Field label="Title">
          <Input value={f.title} maxLength={120} onChange={(v) => set({ title: v })} autoFocus placeholder="e.g. 20% off all courses" />
        </Field>
        {f.kind === 'coupon' && (
          <Field label="Coupon code" hint="No spaces. Create the matching discount code under Products or Join → Discount codes.">
            <Input value={f.body} maxLength={80} onChange={(v) => set({ body: v })} />
          </Field>
        )}
        {f.kind === 'link' && (
          <Field label="Link (https://)">
            <Input value={f.body} onChange={(v) => set({ body: v })} placeholder="https://…" />
          </Field>
        )}
        {f.kind === 'text' && (
          <Field label="Text">
            <Textarea rows={5} value={f.body} onChange={(v) => set({ body: v })} />
          </Field>
        )}
        {f.kind === 'file' && (
          <div className="cma-drop">
            <p style={{ marginTop: 0 }}>{file ? <strong>{file.name}</strong> : perk.filename ? <>Current file: <strong>{perk.filename}</strong></> : 'PDF, ZIP, images, or Office files — up to 8 MB'}</p>
            <input type="file" onChange={(e) => pick(e.target)} aria-label="Choose file" />
          </div>
        )}
        <Field label="Note for members (optional)">
          <Input value={f.note ?? ''} maxLength={400} onChange={(v) => set({ note: v })} placeholder="e.g. Valid through the end of the year" />
        </Field>
      </div>
    </Modal>
  );
}

// --- challenges -------------------------------------------------------------------------------------------------------------------------
const ymd = (offset = 0) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);

function Challenges({ group }: { group: any }) {
  const list = useLoad(() => api.get<any[]>(`/api/community/groups/${group.id}/challenges`), [group.id]);
  const badges = useLoad(() => api.get<any>(`/api/community/groups/${group.id}/badges`), [group.id]);
  const [edit, setEdit] = useState<any>(null);
  const [view, setView] = useState<any>(null);
  if (!list.data) return <Spinner />;
  const open = async (c: any) => setEdit(await act(() => api.get<any>(`/api/community/challenges/${c.id}`)));
  return (
    <>
      <div className="cma-grid">
        {list.data.map((c) => (
          <Sec key={c.id} title={`${c.emoji || '🔥'} ${c.title}`} lead={`${d(c.starts_on)} – ${d(c.ends_on)} · ${c.days} days · Goal: ${c.goal_days} check-ins`}>
            <div className="cma-chips">
              <Badge tone={c.status === 'active' ? 'green' : c.status === 'draft' ? 'gray' : 'blue'}>{c.status === 'active' ? "Open" : c.status === 'draft' ? 'Draft' : "Archived"}</Badge>
              <Badge tone={c.phase === 'running' ? 'yellow' : 'gray'}>{c.phase === 'running' ? 'In progress' : c.phase === 'upcoming' ? 'Starting soon' : 'Ended'}</Badge>
              <Badge>{c.members} participants</Badge>
              <Badge tone="green">{c.done} completed</Badge>
            </div>
            <div className="cma-actions">
              <button className="btn secondary" onClick={() => open(c)}>
                Edit
              </button>
              <button className="btn secondary" onClick={() => setView(c)}>
                Participants
              </button>
            </div>
          </Sec>
        ))}
        <Sec title="New challenge" lead="A time-limited goal, such as “Write for 30 days.” Members check in daily, earn points, and appear on their own leaderboard.">
          <button className="btn" onClick={() => setEdit({ title: '', emoji: '🔥', description: '', starts_on: ymd(1), ends_on: ymd(30), goal_days: null, status: 'draft', points_checkin: null, points_complete: null, badge_id: '', require_note: false, reminder_hour: 18, tasks: [] })}>
            + Create challenge
          </button>
        </Sec>
      </div>
      {edit && <ChallengeEditor group={group} challenge={edit} badges={badges.data?.badges ?? []} onClose={() => setEdit(null)} onDone={() => (setEdit(null), void list.reload())} />}
      {view && <Participants challenge={view} onClose={() => setView(null)} />}
    </>
  );
}

function ChallengeEditor({ group, challenge, badges, onClose, onDone }: { group: any; challenge: any; badges: any[]; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState<any>({ ...challenge, badge_id: challenge.badge_id ?? '', tasks: challenge.tasks ?? [] });
  const set = (patch: any) => setF((x: any) => ({ ...x, ...patch }));
  const days = Math.max(1, Math.round((Date.parse(f.ends_on) - Date.parse(f.starts_on)) / 864e5) + 1) || 1;
  const task = (day: number) => f.tasks.find((t: any) => t.day === day);
  const setTask = (day: number, patch: any) => {
    const cur = task(day);
    const next = { ...(cur ?? { day, title: '', body: '' }), ...patch };
    set({ tasks: [...f.tasks.filter((t: any) => t.day !== day), ...(next.title || next.body ? [next] : [])].sort((a: any, b: any) => a.day - b.day) });
  };
  const body = () => ({
    title: f.title,
    emoji: f.emoji,
    description: f.description,
    starts_on: f.starts_on,
    ends_on: f.ends_on,
    goal_days: f.goal_days ?? undefined,
    status: f.status,
    points_checkin: f.points_checkin,
    points_complete: f.points_complete,
    badge_id: f.badge_id || null,
    require_note: !!f.require_note,
    reminder_hour: f.reminder_hour,
    tasks: f.tasks.filter((t: any) => t.title.trim() && t.day <= days),
  });
  const save = async () => (await act(() => (challenge.id ? api.patch(`/api/community/challenges/${challenge.id}`, body()) : api.post(`/api/community/groups/${group.id}/challenges`, body())), "Saved")) && onDone();
  return (
    <Modal
      title={challenge.id ? `Challenge “${challenge.title}”` : 'New challenge'}
      onClose={onClose}
      wide
      footer={
        <>
          {challenge.id && (
            <button className="btn danger" onClick={async () => (await confirmAsk(`Delete challenge “${challenge.title}” and all its check-ins?`)) && (await act(() => api.del(`/api/community/challenges/${challenge.id}`), "Deleted")) && onDone()}>
              Delete
            </button>
          )}
          <button className="btn" disabled={!f.title.trim()} onClick={save}>
            Save
          </button>
        </>
      }
    >
      <div className="cma">
        <div className="cma-two">
          <Field label="Title">
            <Input value={f.title} maxLength={120} onChange={(v) => set({ title: v })} autoFocus />
          </Field>
          <Field label="Icon">
            <Input value={f.emoji} maxLength={4} onChange={(v) => set({ emoji: v })} />
          </Field>
        </div>
        <Field label="Description (Markdown)">
          <MarkdownEditor value={f.description} onChange={(v) => set({ description: v })} rows={6} />
        </Field>
        <div className="cma-two">
          <Field label="First day">
            <Input type="date" value={f.starts_on} onChange={(v) => set({ starts_on: v })} />
          </Field>
          <Field label="Last day" hint={`${days} days`}>
            <Input type="date" value={f.ends_on} onChange={(v) => set({ ends_on: v })} />
          </Field>
          <NumberField label="Check-in goal" min={1} max={days} value={f.goal_days} onChange={(v) => set({ goal_days: v })} hint="Leave blank to include every day" />
          <Field label="Status">
            <Select value={f.status} onChange={(v) => set({ status: v })} options={[['draft', 'Draft (hidden from members)'], ['active', "Open"], ['archived', "Archived"]]} />
          </Field>
        </div>
        <div className="cma-two">
          <NumberField label="Points per check-in" min={0} max={1000} value={f.points_checkin} onChange={(v) => set({ points_checkin: v })} hint="Leave blank to use the group default" />
          <NumberField label="Completion bonus" min={0} max={1000} value={f.points_complete} onChange={(v) => set({ points_complete: v })} hint="Leave blank to use the group default" />
          <Field label="Badge for completion">
            <Select value={f.badge_id} onChange={(v) => set({ badge_id: v })} placeholder="None" options={badges.map((b) => [b.id, `${b.emoji} ${b.name}`])} />
          </Field>
          <NumberField label="Reminder at (hour)" min={0} max={23} value={f.reminder_hour} onChange={(v) => set({ reminder_hour: v })} hint="Leave blank to disable reminders" />
        </div>
        <Check checked={!!f.require_note} onChange={(v) => set({ require_note: v })} label="Require a short note with each check-in" />
        <h4 style={{ margin: '8px 0 0' }}>Daily tasks (optional)</h4>
        <p className="muted small" style={{ margin: 0 }}>
          Members see the task for the current day. Days without a task are still available for check-ins.
        </p>
        <div className="cma-days">
          {Array.from({ length: Math.min(days, 366) }, (_x, i) => i + 1).map((day) => (
            <details key={day} open={!!task(day)?.title && days <= 14}>
              <summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                Day {day} {task(day)?.title ? '✓' : ''}
              </summary>
              <Input value={task(day)?.title ?? ''} onChange={(v) => setTask(day, { title: v })} placeholder="Task" aria-label={`Task for day ${day}`} />
              <Textarea rows={2} value={task(day)?.body ?? ''} onChange={(v) => setTask(day, { body: v })} placeholder="Note (optional)" aria-label={`Note for day ${day}`} />
            </details>
          ))}
        </div>
      </div>
    </Modal>
  );
}

function Participants({ challenge, onClose }: { challenge: any; onClose: () => void }) {
  const r = useLoad(() => api.get<any[]>(`/api/community/challenges/${challenge.id}/participants`), [challenge.id]);
  return (
    <Modal title={`Participants: ${challenge.title}`} onClose={onClose} wide>
      {!r.data ? (
        <Spinner />
      ) : r.data.length ? (
        <div className="table-wrap">
          <table className="t cma-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Check-ins</th>
                <th>Series</th>
                <th>Longest streak</th>
                <th>Joined</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {r.data.map((p) => (
                <tr key={p.contact_id}>
                  <td>
                    {p.name}
                    <div className="muted small">{p.email}</div>
                  </td>
                  <td>
                    {p.checkins} / {challenge.goal_days}
                  </td>
                  <td>{p.streak}</td>
                  <td>{p.best_streak}</td>
                  <td className="muted">{d(p.joined_at)}</td>
                  <td>{p.completed_at && <Badge tone="green">Completed</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No participants yet.</Empty>
      )}
    </Modal>
  );
}

// --- live ---------------------------------------------------------------------------------------------------------------------------------
function Live({ group, onChange }: { group: any; onChange: () => void }) {
  const list = useLoad(() => api.get<any[]>(`/api/community/groups/${group.id}/live`), [group.id]);
  const [rec, setRec] = useState<any>(null);
  const [att, setAtt] = useState<any>(null);
  const [nw, setNw] = useState<any>(null);
  if (!list.data) return <Spinner />;
  const toggle = (e: any, on: boolean) => run(() => api.put(`/api/community/events/${e.event_id}/live`, { enabled: on }), on ? 'Live-Call eingeschaltet' : 'Ausgeschaltet', () => void list.reload());
  const server = list.data[0]?.jitsi_server;
  const upcoming = list.data.filter((e) => e.ends_at >= new Date().toISOString());
  const past = list.data.filter((e) => e.ends_at < new Date().toISOString());
  const row = (e: any) => (
    <li key={e.event_id}>
      <div className="grow">
        <div>
          <strong>{e.title}</strong> {e.live && <Badge tone="red">Live-Call</Badge>}
        </div>
        <div className="muted small">
          {dt(e.starts_at)} – {dt(e.ends_at)}
          {e.live ? ` · ${e.attendees} attending` : ''}
          {e.recording_post_id ? ' · Recording published' : ''}
        </div>
      </div>
      {e.live ? (
        <>
          <button className="btn small secondary" onClick={() => setAtt(e)}>
            Attendees
          </button>
          <button className="btn small secondary" onClick={() => setRec(e)}>
            Recording
          </button>
          <button className="btn small ghost" onClick={() => toggle(e, false)}>
            Turn off
          </button>
        </>
      ) : (
        <button className="btn small" onClick={() => toggle(e, true)}>
          Enable live room
        </button>
      )}
    </li>
  );
  return (
    <>
      <div className="cma-grid">
        <Sec title="Live calls" lead="Turn an event into a live call with its own Jitsi video room in the community. Attendees are counted and earn points. Afterwards, attach the recording as a post.">
          <p className="muted small" style={{ marginTop: 0 }}>
            Video server: <strong>{server ?? 'https://meet.jit.si'}</strong>. Set up your own Jitsi server under Group settings → Live. The room opens 15 minutes before the event, and all members receive a reminder shortly before it starts.
          </p>
          <button className="btn" onClick={() => setNw({ title: '', starts_at: '', ends_at: '', description: '' })}>
            + New live call
          </button>
        </Sec>
        <Sec title="Upcoming events">
          {upcoming.length ? <ul className="cma-list">{upcoming.map(row)}</ul> : <p className="muted">No upcoming events.</p>}
        </Sec>
        <Sec title="Past events">{past.length ? <ul className="cma-list">{past.slice(0, 12).map(row)}</ul> : <p className="muted">None yet.</p>}</Sec>
      </div>
      {nw && <NewLive group={group} f={nw} onClose={() => setNw(null)} onDone={() => (setNw(null), void list.reload(), onChange())} />}
      {rec && <Recording group={group} event={rec} onClose={() => setRec(null)} onDone={() => (setRec(null), void list.reload(), onChange())} />}
      {att && <Attendance event={att} onClose={() => setAtt(null)} />}
    </>
  );
}

function NewLive({ group, f: init, onClose, onDone }: { group: any; f: any; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState(init);
  return (
    <Modal
      title="New live call"
      onClose={onClose}
      footer={
        <button
          className="btn"
          disabled={!f.title.trim() || !f.starts_at}
          onClick={async () => {
            const ev = await act(() => api.post<any>(`/api/community/groups/${group.id}/events`, { title: f.title, description: f.description, starts_at: new Date(f.starts_at).toISOString(), ends_at: f.ends_at ? new Date(f.ends_at).toISOString() : undefined, notify: true }));
            if (ev && (await act(() => api.put(`/api/community/events/${ev.id}/live`, { enabled: true }), 'Live call created'))) onDone();
          }}
        >
          Create
        </button>
      }
    >
      <div className="cma">
        <Field label="Title">
          <Input value={f.title} onChange={(v) => setF({ ...f, title: v })} autoFocus placeholder="z. B. Fragerunde" />
        </Field>
        <div className="cma-two">
          <Field label="Start">
            <Input type="datetime-local" value={f.starts_at} onChange={(v) => setF({ ...f, starts_at: v })} />
          </Field>
        <Field label="End time (optional; defaults to one hour)">
            <Input type="datetime-local" value={f.ends_at} onChange={(v) => setF({ ...f, ends_at: v })} />
          </Field>
        </div>
        <Field label="Description (optional)">
          <Textarea rows={3} value={f.description} onChange={(v) => setF({ ...f, description: v })} />
        </Field>
        <p className="muted small" style={{ margin: 0 }}>
          All members will be notified about the new event.
        </p>
      </div>
    </Modal>
  );
}

function Recording({ group, event, onClose, onDone }: { group: any; event: any; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ video_url: '', title: `Recording: ${event.title}`, notify: true, channel_id: '' });
  return (
    <Modal
      title={`Recording: ${event.title}`}
      onClose={onClose}
      footer={
        <button className="btn" disabled={!f.video_url.trim()} onClick={async () => (await act(() => api.post(`/api/community/events/${event.event_id}/recording`, f), 'Post published')) && onDone()}>
          Publish as post
        </button>
      }
    >
      <div className="cma">
        <p className="muted" style={{ marginTop: 0 }}>
          Upload the recording to YouTube (unlisted), Vimeo, or Loom, then paste the link here. It will appear as a community post and on the event's live page.
        </p>
        <Field label="Video link">
          <Input value={f.video_url} onChange={(v) => setF({ ...f, video_url: v })} autoFocus placeholder="https://…" />
        </Field>
        <Field label="Post title">
          <Input value={f.title} onChange={(v) => setF({ ...f, title: v })} />
        </Field>
        <Field label="Channel">
          <Select value={f.channel_id} onChange={(v) => setF({ ...f, channel_id: v })} placeholder="First available channel" options={(group.channels ?? []).map((c: any) => [c.id, c.name])} />
        </Field>
        <Check checked={f.notify} onChange={(v) => setF({ ...f, notify: v })} label="Notify all members" />
      </div>
    </Modal>
  );
}

function Attendance({ event, onClose }: { event: any; onClose: () => void }) {
  const r = useLoad(() => api.get<any[]>(`/api/community/events/${event.event_id}/attendance`), [event.event_id]);
  return (
    <Modal title={`Attendance: ${event.title}`} onClose={onClose}>
      {!r.data ? <Spinner /> : r.data.length ? <ul className="cma-list">{r.data.map((a) => <li key={a.contact_id}><div className="grow"><strong>{a.name}</strong><div className="muted small">{a.email} · {dt(a.joined_at)}</div></div></li>)}</ul> : <Empty>No attendees yet.</Empty>}
    </Modal>
  );
}

// --- points ----------------------------------------------------------------------------------------------------------------------------------------
function Points({ group }: { group: any }) {
  const ext = useLoad(() => api.get<any>(`/api/community/groups/${group.id}/ext`), [group.id]);
  const arch = useLoad(() => api.get<any[]>(`/api/community/groups/${group.id}/leaderboard/archive`), [group.id]);
  const [f, setF] = useState<any>(null);
  const [give, setGive] = useState<any>(null);
  if (ext.data && !f) setF({ points: { ...ext.data.points }, leaderboard: { ...ext.data.leaderboard } });
  if (!f) return <Spinner />;
  const set = (k: string, v: number | null) => setF({ ...f, points: { ...f.points, [k]: v ?? 0 } });
  return (
    <>
      <div className="cma-grid">
        <Sec title="Point values" lead="Configure points for posts, comments, and likes under Settings. Set point values for courses, live calls, and challenges here (0 = none).">
          <div className="cma-two">
            <NumberField label="Completing a course" min={0} max={1000} value={f.points.course} onChange={(v) => set('course', v)} />
            <NumberField label="Attending a live call" min={0} max={1000} value={f.points.event} onChange={(v) => set('event', v)} />
            <NumberField label="Challenge-Check-in" min={0} max={1000} value={f.points.challenge_checkin} onChange={(v) => set('challenge_checkin', v)} />
            <NumberField label="Completing a challenge" min={0} max={1000} value={f.points.challenge_complete} onChange={(v) => set('challenge_complete', v)} />
          </div>
          <div className="cma-actions">
            <button className="btn" onClick={() => run(() => api.put(`/api/community/groups/${group.id}/ext`, f), "Saved")}>
              Save
            </button>
            <button className="btn secondary" onClick={() => setGive({})}>
              Award points manually
            </button>
          </div>
        </Sec>
        <Sec title="Monthly leaderboard reset" lead="With a monthly reset, “This month” starts on the first day, giving new members a chance to compete. Lifetime points and levels remain unchanged. The previous month's top three are notified and listed in the archive.">
          <Check checked={f.leaderboard.reset === 'monthly'} onChange={(v) => setF({ ...f, leaderboard: { reset: v ? 'monthly' : 'none' } })} label="Reset leaderboard each calendar month" />
          <div className="cma-actions">
            <button className="btn" onClick={() => run(() => api.put(`/api/community/groups/${group.id}/ext`, f), "Saved", () => void arch.reload())}>
              Save
            </button>
          </div>
          {arch.data?.length ? (
            <>
              <h4 style={{ margin: '14px 0 4px' }}>Archive</h4>
              {arch.data.map((m) => (
                <details key={m.month}>
                  <summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer' }}>{m.month}</summary>
                  <ol>
                    {m.rows.map((r: any) => (
                      <li key={r.contact_id}>
                        {r.name || 'Member'} – {r.points} points
                      </li>
                    ))}
                  </ol>
                </details>
              ))}
            </>
          ) : null}
        </Sec>
      </div>
      {give && <GivePoints group={group} onClose={() => setGive(null)} />}
    </>
  );
}

function GivePoints({ group, onClose }: { group: any; onClose: () => void }) {
  const [m, setM] = useState<any>(null);
  const [pts, setPts] = useState<number | null>(10);
  const [reason, setReason] = useState('');
  return (
    <Modal
      title="Award points manually"
      onClose={onClose}
      footer={
        m && (
          <button className="btn" disabled={!pts} onClick={async () => (await act(() => api.post(`/api/community/groups/${group.id}/points`, { contact_id: m.contact_id, points: pts, reason }), `${pts! > 0 ? '+' : ''}${pts} points`)) && onClose()}>
            Vergeben
          </button>
        )
      }
    >
      {!m ? (
        <MemberPick group={group} onPick={setM} />
      ) : (
        <div className="cma">
          <p style={{ marginTop: 0 }}>
            Awarding points to <strong>{m.display_name || m.email}</strong> ({m.points} points currently)
          </p>
          <NumberField label="Points (negative values subtract)" min={-10000} max={10000} value={pts} onChange={setPts} />
          <Field label="Reason (optional)">
            <Input value={reason} onChange={setReason} />
          </Field>
        </div>
      )}
    </Modal>
  );
}

