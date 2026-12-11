import { useEffect, useState } from 'react';
import { Icon } from '../icons';
import { ago, api, currentLocation, d, dt, name } from '../api';
import { act, Badge, Check, CodeBox, confirmAsk, Empty, Field, Input, Link, Modal, navigate, PageHead, pressable, Select, Spinner, Tabs, TagInput, Textarea, useLoad } from '../ui';
import { ImagePicker, MarkdownEditor } from './ContentKit';
import { useCourses } from './Courses';
import { lazyPages } from '../lazy';
import { MoreFields } from '../areas/fields';
import { communityMoreValues } from '../areas/marketing-fields';
import { SortableGrid } from '../sortable/Sortable';

const { JoinTab } = lazyPages(() => import('./CommunityJoin'), 'JoinTab');
const { StatsTab } = lazyPages(() => import('./CommunityStats'), 'StatsTab');
const { GrowthTab } = lazyPages(() => import('./CommunityGrowth'), 'GrowthTab');
const { EngageTab } = lazyPages(() => import('./CommunityEngage'), 'EngageTab');
const { MessagesTab } = lazyPages(() => import('./CommunityMessages'), 'MessagesTab');
const { ImportModal } = lazyPages(() => import('./CommunityImport'), 'ImportModal');

/**
 * Community (Seiten → Community): groups with channels in the member portal. Moderation (posts,
 * comments, reports, bans), events, leaderboard, access rules, word filter, rate limits, points and
 * levels. Members write in the portal; the team can post and answer from here.
 */

export const useGroups = () => useLoad(() => api.get<any[]>('/api/community/groups'), []);

const MODE_LABEL: Record<string, string> = { all: 'Everyone in the member area', courses: 'Participants in selected courses', tags: 'Contacts with selected tags', join: 'Join through the community page' };
const fileUrl = (u: string) => `${u}${u.includes('?') ? '&' : '?'}locationId=${encodeURIComponent(currentLocation())}`;
const toLocalInput = (iso?: string) => {
  if (!iso) return '';
  const dd = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dd.getFullYear()}-${pad(dd.getMonth() + 1)}-${pad(dd.getDate())}T${pad(dd.getHours())}:${pad(dd.getMinutes())}`;
};
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : '');

function accessText(g: any, courses: any[]) {
  const a = g.access ?? {};
  if (a.mode === 'courses') return `Courses: ${(a.course_ids ?? []).map((id: string) => courses.find((c) => c.id === id)?.title ?? '?').join(', ') || '–'}`;
  if (a.mode === 'tags') return `Tags: ${(a.tags ?? []).join(', ') || '–'}`;
  if (a.mode === 'join') return MODE_LABEL.join;
  return MODE_LABEL.all;
}

// --- list page ------------------------------------------------------------------------------
function NewGroup({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState({ name: '', description: '' });
  const create = async () => {
    const r = await act(() => api.post('/api/community/groups', f));
    if (r) navigate(`community/${r.id}`);
  };
  return (
    <Modal
      title="New group"
      onClose={onClose}
      footer={
        <button className="btn" disabled={!f.name.trim()} onClick={create}>
          Create
        </button>
      }
    >
      <Field tour="community-name" label="Name" hint="Starts with the General, Introductions, and Announcements (team only) channels. Access: everyone in the member area; you can change it later.">
        <Input value={f.name} onChange={(v) => setF({ ...f, name: v })} autoFocus placeholder="e.g. Mastermind" />
      </Field>
      <Field label="Description (optional)">
        <Textarea value={f.description} onChange={(v) => setF({ ...f, description: v })} rows={3} />
      </Field>
    </Modal>
  );
}

function DigestSettings() {
  const s = useLoad(() => api.get('/api/community/settings'), []);
  const [v, setV] = useState<any>(null);
  useEffect(() => {
    if (s.data) setV(s.data);
  }, [s.data]);
  if (!v) return <Spinner />;
  return (
    <div className="grid2 course-settings">
      <div className="card">
        <h2>Member portal</h2>
        <Field label="Community-Adresse">
          <CodeBox text={v.portal_url} />
        </Field>
        <p className="muted small">Members sign in with their email using a login link, just as they do for courses. Anyone with access through a group (tag or course) can also sign in.</p>
      </div>
      <div className="card">
        <h2>Daily digest</h2>
        <Check checked={v.digest_enabled} onChange={(x) => setV({ ...v, digest_enabled: x })} label="Email members their unread notifications once a day" />
        <Field label="Send time" hint="Uses the sub-account time zone. Sent through Settings → Email & SMS (SMTP); members can unsubscribe in their profile.">
          <Select value={String(v.digest_hour)} onChange={(x) => setV({ ...v, digest_hour: Number(x) })} options={Array.from({ length: 24 }, (_, h) => [String(h), `${String(h).padStart(2, '0')}:00`] as [string, string])} />
        </Field>
        <button className="btn" onClick={() => act(() => api.put('/api/community/settings', { digest_enabled: v.digest_enabled, digest_hour: v.digest_hour }), "Saved")}>
          Save
        </button>
      </div>
    </div>
  );
}

export function Community({ tab: initial }: { tab?: string }) {
  const groups = useGroups();
  const courses = useCourses();
  const [tab, setTab] = useState(initial === 'reports' || initial === 'settings' ? initial : 'groups');
  const [modal, setModal] = useState(false);
  const open = (groups.data ?? []).reduce((n, g) => n + (g.open_reports || 0), 0);
  return (
    <>
      <PageHead title="Community" sub="Groups with channels, posts, events, and a leaderboard in the member area">
        <button className="btn" data-tour="community-new" onClick={() => setModal(true)}>
          + New group
        </button>
      </PageHead>
      <Tabs tabs={[['groups', 'Groups'], ['reports', `Reports${open ? ` (${open})` : ''}`], ['settings', 'Settings']]} value={tab} onChange={setTab} />
      {tab === 'reports' ? (
        <Reports onChange={groups.reload} />
      ) : tab === 'settings' ? (
        <DigestSettings />
      ) : groups.loading && !groups.data ? (
        <Spinner />
      ) : groups.data?.length ? (
        <SortableGrid id="community-list" className="course-grid" data-tour="community-list">
          {groups.data.map((g) => (
            <div key={g.id} className="card course-card" {...pressable(() => navigate(`community/${g.id}`))}>
              <div className="course-cover cm-cover-admin" style={g.cover_image ? { backgroundImage: `url("${g.cover_image}")` } : undefined}>
                {!g.cover_image && <Icon name="community" size={34} />}
                <Badge tone={g.status === 'active' ? 'green' : 'gray'}>{g.status === 'active' ? "Active" : "Archived"}</Badge>
              </div>
              <div className="course-body">
                <h3>{g.name}</h3>
                <div className="muted small">{accessText(g, courses.data ?? [])}</div>
                <div className="small">
                  <Icon name="contacts" size={14} /> {g.members} members · {g.posts} posts
                  {g.upcoming_events ? ` · ${g.upcoming_events} events` : ''}
                </div>
                {g.open_reports > 0 && <Badge tone="red">{g.open_reports} open reports</Badge>}
              </div>
            </div>
          ))}
        </SortableGrid>
      ) : (
        <Empty action={<button className="btn" onClick={() => setModal(true)}>Create your first group</button>}>
          No community yet. Create a group where members can post, comment, earn points, and see your events in the member area.
        </Empty>
      )}
      {modal && <NewGroup onClose={() => setModal(false)} />}
    </>
  );
}

// --- reports ---------------------------------------------------------------------------------------
function Reports({ groupId, onChange }: { groupId?: string; onChange?: () => void }) {
  const [status, setStatus] = useState('open');
  const list = useLoad(() => api.get<any[]>(`/api/community/reports?status=${status}${groupId ? `&group_id=${groupId}` : ''}`), [status, groupId]);
  const [view, setView] = useState('');
  const decide = async (r: any, action: string) => {
    if (action === 'delete' && !confirmAsk('Delete permanently?')) return;
    if (await act(() => api.patch(`/api/community/reports/${r.id}`, { action }), action === 'dismiss' ? 'Report dismissed' : action === 'hide' ? 'Hidden' : 'Deleted')) {
      void list.reload();
      onChange?.();
    }
  };
  return (
    <>
      <div className="row" style={{ marginBottom: 12, alignItems: 'center' }}>
        <div style={{ width: 200 }}>
          <Select value={status} onChange={setStatus} options={[['open', 'Open'], ['resolved', 'Resolved'], ['dismissed', 'Dismissed'], ['all', 'All']]} />
        </div>
        <span className="muted small">Members can report posts and comments in the member area. Content is automatically hidden after it reaches the report threshold, until you decide what to do.</span>
      </div>
      {list.loading && !list.data ? (
        <Spinner />
      ) : list.data?.length ? (
        list.data.map((r) => (
          <div key={r.id} className="card cm-report-card">
            <div className="row" style={{ alignItems: 'center' }}>
              <Icon name="shield" />
              <strong className="grow">
                {r.kind === 'post' ? "Post" : "Comment"} in „{r.group_name}“
              </strong>
              <Badge tone={r.status === 'open' ? 'red' : 'gray'}>{r.status === 'open' ? 'Open' : r.status === 'resolved' ? 'Resolved' : 'Dismissed'}</Badge>
              {r.target?.status === 'hidden' && <Badge tone="yellow">hidden</Badge>}
            </div>
            <p className="muted small" style={{ margin: '6px 0' }}>
              Reported by {r.contact_id ? <Link to={`contacts/${r.contact_id}`}>{name(r)}</Link> : 'deleted contact'} · {ago(r.created_at)}
              {r.reason ? ` · Reason: “${r.reason}”` : ''}
            </p>
            {r.target ? (
              <blockquote className="cm-quote">
                <strong>{r.target.author_name}</strong>
                {r.target.title ? ` – ${r.target.title}` : ''}
                <div>{String(r.target.body ?? '').slice(0, 400)}</div>
              </blockquote>
            ) : (
              <p className="muted small">This content has since been deleted.</p>
            )}
            {r.status === 'open' && r.target && (
              <div className="actions">
                <button className="btn small secondary" onClick={() => setView(r.target.post_id)}>
                  View
                </button>
                <button className="btn small secondary" onClick={() => decide(r, 'dismiss')}>
                  Dismiss report
                </button>
                <button className="btn small secondary" onClick={() => decide(r, 'hide')}>
                  Hide
                </button>
                <button className="btn small danger" onClick={() => decide(r, 'delete')}>
                  Delete
                </button>
              </div>
            )}
          </div>
        ))
      ) : (
        <Empty>{status === 'open' ? 'No open reports. 🎉' : 'Nothing found.'}</Empty>
      )}
      {view && <PostModal postId={view} onClose={() => setView('')} onChanged={() => void list.reload()} />}
    </>
  );
}

// --- posts -------------------------------------------------------------------------------------------
function TeamPost({ group, onClose, onDone }: { group: any; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ channel_id: group.channels[0]?.id ?? '', title: '', body: '', pinned: false, notify: false });
  const save = async () => (await act(() => api.post(`/api/community/groups/${group.id}/posts`, f), 'Post published')) && onDone();
  return (
    <Modal
      title="Post as team"
      onClose={onClose}
      wide
      footer={
        <button className="btn" disabled={!f.title.trim()} onClick={save}>
          Publish
        </button>
      }
    >
      <div className="grid2">
        <Field label="Channel">
          <Select value={f.channel_id} onChange={(v) => setF({ ...f, channel_id: v })} options={group.channels.map((c: any) => [c.id, `${c.emoji ? `${c.emoji} ` : ''}${c.name}`])} />
        </Field>
        <Field label="Title">
          <Input value={f.title} onChange={(v) => setF({ ...f, title: v })} autoFocus />
        </Field>
      </div>
      <Field label="Text" hint="Mention a member with @handle (find handles in the Members tab).">
        <MarkdownEditor value={f.body} onChange={(v) => setF({ ...f, body: v })} rows={10} />
      </Field>
      <Check checked={f.pinned} onChange={(v) => setF({ ...f, pinned: v })} label="Pin to top" />
      <Check checked={f.notify} onChange={(v) => setF({ ...f, notify: v })} label="Notify all group members (bell + daily email)" />
    </Modal>
  );
}

function PostModal({ postId, onClose, onChanged }: { postId: string; onClose: () => void; onChanged: () => void }) {
  const p = useLoad(() => api.get(`/api/community/posts/${postId}`), [postId]);
  const [reply, setReply] = useState('');
  const [parent, setParent] = useState('');
  const changed = () => (void p.reload(), onChanged());
  const setComment = async (c: any, status: string) => (await act(() => api.patch(`/api/community/comments/${c.id}`, { status }))) && changed();
  const delComment = async (c: any) => confirmAsk('Delete this comment and its replies?') && (await act(() => api.del(`/api/community/comments/${c.id}`), 'Deleted')) && changed();
  const send = async () => {
    if (await act(() => api.post(`/api/community/posts/${postId}/comments`, { body: reply, parent_id: parent || undefined }), "Reply published")) {
      setReply('');
      setParent('');
      changed();
    }
  };
  const post = p.data;
  const top = (post?.comments ?? []).filter((c: any) => !c.parent_id);
  const kids = (id: string) => (post?.comments ?? []).filter((c: any) => c.parent_id === id);
  const comment = (c: any) => (
    <div key={c.id} className={`cm-admin-comment${c.status === 'hidden' ? ' hidden' : ''}${c.parent_id ? ' reply' : ''}`}>
      <div className="row" style={{ alignItems: 'center', gap: 6 }}>
        <strong>{c.author_name}</strong>
        {!c.contact_id && <Badge tone="blue">Team</Badge>}
        {c.status === 'hidden' && <Badge tone="yellow">hidden</Badge>}
        <span className="muted small grow">{dt(c.created_at)}{c.like_count ? ` · ♥ ${c.like_count}` : ''}</span>
        {!c.parent_id && (
          <button className="btn small ghost" onClick={() => setParent(c.id)}>
            Reply
          </button>
        )}
        <button className="btn small ghost" onClick={() => setComment(c, c.status === 'hidden' ? 'visible' : 'hidden')}>
          {c.status === 'hidden' ? "Show" : "Hide"}
        </button>
        <button className="btn small ghost" onClick={() => delComment(c)}>
          Delete
        </button>
      </div>
      <div className="cm-text">{c.body}</div>
    </div>
  );
  return (
    <Modal title={post?.title ?? "Post"} onClose={onClose} wide>
      {!post ? (
        <Spinner />
      ) : (
        <>
          <p className="muted small" style={{ marginTop: 0 }}>
            {post.author_name} {post.by_team ? '(Team)' : post.contact ? <Link to={`contacts/${post.contact.id}`}>· Open contact</Link> : ''} · {post.channel_name ?? ''} {dt(post.created_at)} · ♥ {post.like_count} · {post.comment_count} comments
          </p>
          {post.status === 'hidden' && <p className="notice-warn">Hidden{post.hidden_reason ? ` (${post.hidden_reason})` : ''} — members cannot see this post.</p>}
          {post.body && <div className="cm-text">{post.body}</div>}
          {post.images?.length > 0 && (
            <div className="cm-admin-images">
              {post.images.map((u: string) => (
                <a key={u} href={fileUrl(u)} target="_blank" rel="noreferrer">
                  <img src={fileUrl(u)} alt="" />
                </a>
              ))}
            </div>
          )}
          <h3 style={{ margin: '16px 0 6px' }}>Comments</h3>
          {top.length ? top.map((c: any) => [comment(c), ...kids(c.id).map(comment)]) : <p className="muted">No comments yet.</p>}
          <hr />
          <Field label={parent ? `Reply to ${post.comments.find((c: any) => c.id === parent)?.author_name ?? ''}` : 'Reply as team'}>
            <Textarea value={reply} onChange={setReply} rows={3} />
          </Field>
          <div className="actions">
            <button className="btn" disabled={!reply.trim()} onClick={send}>
              Reply
            </button>
            {parent && (
              <button className="btn ghost" onClick={() => setParent('')}>
                Reply to the post instead of the comment
              </button>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}

function Posts({ group, onChange }: { group: any; onChange: () => void }) {
  const [f, setF] = useState({ channel_id: '', status: '', q: '' });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
  const list = useLoad(() => api.get<any[]>(`/api/community/groups/${group.id}/posts${qs ? `?${qs}` : ''}`), [group.id, qs]);
  const [writing, setWriting] = useState(false);
  const [view, setView] = useState('');
  const refresh = () => (void list.reload(), onChange());
  const patch = async (p: any, body: any, ok: string) => (await act(() => api.patch(`/api/community/posts/${p.id}`, body), ok)) && refresh();
  const del = async (p: any) => confirmAsk(`Delete post “${p.title}” and all comments? Points earned from it will be removed.`) && (await act(() => api.del(`/api/community/posts/${p.id}`), 'Deleted')) && refresh();
  return (
    <>
      <div className="row" style={{ marginBottom: 12, alignItems: 'center' }}>
        <button className="btn" onClick={() => setWriting(true)}>
          + Post as team
        </button>
        <div style={{ width: 190 }}>
          <Select value={f.channel_id} onChange={(v) => setF({ ...f, channel_id: v })} placeholder="All channels" options={group.channels.map((c: any) => [c.id, c.name])} />
        </div>
        <div style={{ width: 160 }}>
          <Select value={f.status} onChange={(v) => setF({ ...f, status: v })} placeholder="All" options={[['visible', "Visible"], ['hidden', "Hidden"]]} />
        </div>
        <div className="grow" style={{ maxWidth: 280 }}>
          <Input value={f.q} onChange={(v) => setF({ ...f, q: v })} placeholder="Search…" />
        </div>
      </div>
      {list.loading && !list.data ? (
        <Spinner />
      ) : list.data?.length ? (
        list.data.map((p) => (
          <div key={p.id} className={`card cm-admin-post${p.status === 'hidden' ? ' hidden' : ''}`}>
            <div className="row" style={{ alignItems: 'center', gap: 8 }}>
              <strong>{p.author_name}</strong>
              {p.by_team ? <Badge tone="blue">Team</Badge> : p.contact && <Link to={`contacts/${p.contact.id}`}>Contact</Link>}
              <span className="muted small grow">
                {p.channel_name} · {ago(p.created_at)}
              </span>
              {p.pinned ? <Badge tone="purple">Pinned</Badge> : null}
              {p.status === 'hidden' && <Badge tone="yellow">Hidden</Badge>}
              {p.reports > 0 && <Badge tone="red">{p.reports} Notices</Badge>}
            </div>
            <h3 className="cm-admin-title" onClick={() => setView(p.id)}>
              {p.title}
            </h3>
            {p.body && <p className="muted cm-clamp">{String(p.body).replace(/[*_#>`~]+/g, '')}</p>}
            <div className="row" style={{ alignItems: 'center', gap: 6 }}>
              <span className="muted small grow">
                ♥ {p.like_count} · {p.comment_count} comments{p.images.length ? ` · ${p.images.length} image(s)` : ''}
              </span>
              <button className="btn small secondary" onClick={() => setView(p.id)}>
                Open
              </button>
              <button className="btn small ghost" onClick={() => patch(p, { pinned: !p.pinned }, p.pinned ? 'Unpinned' : 'Pinned')}>
                {p.pinned ? 'Unpin' : 'Pin'}
              </button>
              <button className="btn small ghost" onClick={() => patch(p, { status: p.status === 'hidden' ? 'visible' : 'hidden' }, p.status === 'hidden' ? "Visible again" : "Hidden")}>
                {p.status === 'hidden' ? "Show" : "Hide"}
              </button>
              <button className="btn small ghost" onClick={() => del(p)}>
                Delete
              </button>
            </div>
          </div>
        ))
      ) : (
        <Empty action={<button className="btn" onClick={() => setWriting(true)}>Write the first post</button>}>No posts{f.channel_id || f.status || f.q ? ' match this filter' : ''}.</Empty>
      )}
      {writing && <TeamPost group={group} onClose={() => setWriting(false)} onDone={() => (setWriting(false), refresh())} />}
      {view && <PostModal postId={view} onClose={() => setView('')} onChanged={refresh} />}
    </>
  );
}

// --- channels ------------------------------------------------------------------------------------------
function Channels({ group, reload }: { group: any; reload: () => void }) {
  const [rows, setRows] = useState<any[]>(group.channels);
  const [add, setAdd] = useState({ name: '', emoji: '', category: '' });
  useEffect(() => setRows(group.channels), [group.channels]);
  const set = (i: number, patch: any) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch, dirty: true } : r)));
  const save = async (c: any) => (await act(() => api.patch(`/api/community/groups/${group.id}/channels/${c.id}`, { name: c.name, emoji: c.emoji, category: c.category, description: c.description, admin_only: !!c.admin_only }), 'Channel saved')) && reload();
  const move = async (i: number, dir: number) => {
    const a = [...rows];
    [a[i], a[i + dir]] = [a[i + dir], a[i]];
    setRows(a);
    (await act(() => api.post(`/api/community/groups/${group.id}/channels/reorder`, { ids: a.map((c) => c.id) }))) && reload();
  };
  const remove = async (c: any) => {
    const others = rows.filter((x) => x.id !== c.id);
    const to = confirmAsk(`Delete channel “${c.name}”? Its posts will be moved to “${others[0]?.name}”.`);
    if (to && (await act(() => api.del(`/api/community/groups/${group.id}/channels/${c.id}?move_to=${others[0].id}`), "Channel deleted"))) reload();
  };
  const create = async () => {
    if (await act(() => api.post(`/api/community/groups/${group.id}/channels`, add), "Channel created")) {
      setAdd({ name: '', emoji: '', category: '' });
      reload();
    }
  };
  return (
    <div className="card">
      <p className="muted small" style={{ marginTop: 0 }}>
        Channels organize posts (e.g. General, Questions, Wins). Categories group channels in the sidebar. “Team only” means members can read and comment, but cannot create posts.
      </p>
      <div className="table-wrap">
        <table className="t">
          <thead>
            <tr>
              <th style={{ width: 70 }}>Emoji</th>
              <th>Name</th>
              <th>Category</th>
              <th>Description</th>
              <th>Team only</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((c, i) => (
              <tr key={c.id}>
                <td>
                  <Input value={c.emoji} onChange={(v) => set(i, { emoji: v })} maxLength={8} aria-label={`Channel emoji ${i + 1}`} />
                </td>
                <td>
                  <Input value={c.name} onChange={(v) => set(i, { name: v })} aria-label={`Channel name ${i + 1}`} />
                </td>
                <td>
                  <Input value={c.category} onChange={(v) => set(i, { category: v })} placeholder="–" aria-label={`Channel category ${i + 1}`} />
                </td>
                <td>
                  <Input value={c.description} onChange={(v) => set(i, { description: v })} placeholder="optional" aria-label={`Channel description ${i + 1}`} />
                </td>
                <td>
                  <input type="checkbox" checked={!!c.admin_only} onChange={(e) => set(i, { admin_only: e.target.checked ? 1 : 0 })} aria-label={`Only the team can post in channel ${i + 1}`} />
                </td>
                <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                  <button className="icon-btn" disabled={!i} onClick={() => move(i, -1)} aria-label="Move up">
                    ↑
                  </button>
                  <button className="icon-btn" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label="Move down">
                    ↓
                  </button>
                  <button className="btn small" disabled={!c.dirty} onClick={() => save(c)}>
                    Save
                  </button>{' '}
                  <button className="btn small ghost" disabled={rows.length <= 1} onClick={() => remove(c)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="row" style={{ marginTop: 12, alignItems: 'flex-end' }}>
        <div style={{ width: 80 }}>
          <Field label="Emoji">
            <Input value={add.emoji} onChange={(v) => setAdd({ ...add, emoji: v })} maxLength={8} placeholder="💡" />
          </Field>
        </div>
        <div className="grow">
          <Field label="New channel">
            <Input value={add.name} onChange={(v) => setAdd({ ...add, name: v })} placeholder="e.g. Questions" />
          </Field>
        </div>
        <div style={{ width: 180 }}>
          <Field label="Category">
            <Input value={add.category} onChange={(v) => setAdd({ ...add, category: v })} placeholder="optional" />
          </Field>
        </div>
        <div className="field">
          <button className="btn" disabled={!add.name.trim()} onClick={create}>
            + Channel
          </button>
        </div>
      </div>
    </div>
  );
}

// --- members & leaderboard -----------------------------------------------------------------------------
function Members({ group, onChange }: { group: any; onChange: () => void }) {
  const [q, setQ] = useState('');
  const list = useLoad(() => api.get<any[]>(`/api/community/groups/${group.id}/members${q ? `?q=${encodeURIComponent(q)}` : ''}`), [group.id, q]);
  const [ban, setBan] = useState<any>(null);
  const [moving, setMoving] = useState(false);
  const [form, setForm] = useState({ reason: '', hide_content: false });
  const doBan = async () => {
    if (await act(() => api.post(`/api/community/groups/${group.id}/members/${ban.contact_id}/ban`, form), 'Member blocked')) {
      setBan(null);
      void list.reload();
      onChange();
    }
  };
  const unban = async (m: any) => (await act(() => api.del(`/api/community/groups/${group.id}/members/${m.contact_id}/ban`), 'Member unblocked')) && list.reload();
  return (
    <>
      <div className="row" style={{ marginBottom: 12, alignItems: 'center' }}>
        <div style={{ width: 280 }}>
          <Input value={q} onChange={setQ} placeholder="Search members…" />
        </div>
        <button className="btn secondary" data-tour="community-import-open" onClick={() => setMoving(true)}>
          Import / export
        </button>
        <span className="muted small">Members appear here the first time they open the group. Set who has access under “Settings.”</span>
      </div>
      {moving && <ImportModal group={group} onClose={() => setMoving(false)} onDone={() => (void list.reload(), onChange())} />}
      {list.loading && !list.data ? (
        <Spinner />
      ) : list.data?.length ? (
        <div className="table-wrap">
          <table className="t">
            <thead>
              <tr>
                <th>Member</th>
                <th>Level</th>
                <th>Points</th>
                <th>Posts / comments</th>
                <th>Joined</th>
                <th>Last seen</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.data.map((m) => (
                <tr key={m.contact_id}>
                  <td>
                    <Link to={`contacts/${m.contact_id}`}>{m.display_name || name(m)}</Link>
                    <div className="muted small">
                      @{m.handle} · {m.email}
                    </div>
                  </td>
                  <td>
                    <Badge tone="blue">{m.level}</Badge> <span className="small">{m.level_name}</span>
                  </td>
                  <td>{m.points}</td>
                  <td>
                    {m.posts} / {m.comments}
                  </td>
                  <td className="muted">{d(m.joined_at)}</td>
                  <td className="muted">{m.last_seen_at ? ago(m.last_seen_at) : '–'}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {m.banned_at ? (
                      <>
                        <Badge tone="red">Blocked{m.ban_reason ? `: ${m.ban_reason}` : ''}</Badge>{' '}
                        <button className="btn small secondary" onClick={() => unban(m)}>
                          Unblock
                        </button>
                      </>
                    ) : (
                      <button className="btn small ghost" onClick={() => (setForm({ reason: '', hide_content: false }), setBan(m))}>
                        Block
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No members yet.</Empty>
      )}
      {ban && (
        <Modal
          title={`Block ${ban.display_name || name(ban)}`}
          onClose={() => setBan(null)}
          footer={
            <button className="btn danger" onClick={doBan}>
              Block
            </button>
          }
        >
          <p className="muted" style={{ marginTop: 0 }}>
            Blocked members can no longer see this group, but they can still access other groups and courses. You can unblock them at any time.
          </p>
          <Field label="Reason (team only)">
            <Input value={form.reason} onChange={(v) => setForm({ ...form, reason: v })} autoFocus />
          </Field>
          <Check checked={form.hide_content} onChange={(v) => setForm({ ...form, hide_content: v })} label="Hide all posts and comments by this member" />
        </Modal>
      )}
    </>
  );
}

function Leaderboard({ group }: { group: any }) {
  const [period, setPeriod] = useState('month');
  const list = useLoad(() => api.get<any[]>(`/api/community/groups/${group.id}/leaderboard?period=${period}`), [group.id, period]);
  return (
    <div className="card">
      <div className="seg" style={{ marginBottom: 12 }}>
        {[
          ['week', "7 days"],
          ['month', "30 days"],
          ['all', 'All time'],
        ].map(([k, l]) => (
          <button key={k} className={period === k ? 'on' : ''} onClick={() => setPeriod(k)}>
            {l}
          </button>
        ))}
      </div>
      {list.data?.length ? (
        <table className="t">
          <thead>
            <tr>
              <th>#</th>
              <th>Member</th>
              <th>Level</th>
              <th>Points in period</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {list.data.map((r) => (
              <tr key={r.contact_id}>
                <td>{r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank}</td>
                <td>
                  <Link to={`contacts/${r.contact_id}`}>{r.display_name || 'Member'}</Link> <span className="muted small">@{r.handle}</span>
                </td>
                <td>
                  {r.level} · {r.level_name}
                </td>
                <td>
                  <strong>{r.points}</strong>
                </td>
                <td className="muted">{r.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : list.loading ? (
        <Spinner />
      ) : (
        <Empty>No points in this period yet.</Empty>
      )}
    </div>
  );
}

// --- events --------------------------------------------------------------------------------------------
function EventEditor({ group, event, onClose, onDone }: { group: any; event: any; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ title: event?.title ?? '', starts: toLocalInput(event?.starts_at), ends: toLocalInput(event?.ends_at), link: event?.link ?? '', description: event?.description ?? '', notify: false });
  const save = async () => {
    const body = { title: f.title, starts_at: fromLocalInput(f.starts), ends_at: fromLocalInput(f.ends), link: f.link, description: f.description, notify: f.notify };
    const r = await act(() => (event ? api.patch(`/api/community/events/${event.id}`, body) : api.post(`/api/community/groups/${group.id}/events`, body)), 'Event saved');
    if (r) onDone();
  };
  return (
    <Modal
      title={event ? 'Edit event' : 'New event'}
      onClose={onClose}
      footer={
        <button className="btn" disabled={!f.title.trim() || !f.starts} onClick={save}>
          Save
        </button>
      }
    >
      <Field label="Title">
        <Input value={f.title} onChange={(v) => setF({ ...f, title: v })} autoFocus placeholder="e.g. Live Q&A" />
      </Field>
      <div className="grid2">
        <Field label="Start">
          <Input type="datetime-local" value={f.starts} onChange={(v) => setF({ ...f, starts: v })} />
        </Field>
        <Field label="End" hint="Leave blank for a 1-hour event">
          <Input type="datetime-local" value={f.ends} onChange={(v) => setF({ ...f, ends: v })} />
        </Field>
      </div>
      <Field label="Link (Zoom, Jitsi, Google Meet …)" hint="Must start with https://. Members will see “Join.”">
        <Input value={f.link} onChange={(v) => setF({ ...f, link: v })} placeholder="https://meet.jit.si/…" />
      </Field>
      <Field label="Description (optional, Markdown)">
        <Textarea value={f.description} onChange={(v) => setF({ ...f, description: v })} rows={3} />
      </Field>
      {!event && <Check checked={f.notify} onChange={(v) => setF({ ...f, notify: v })} label="Notify group members" />}
    </Modal>
  );
}

function Events({ group, onChange }: { group: any; onChange: () => void }) {
  const [past, setPast] = useState(false);
  const list = useLoad(() => api.get<any[]>(`/api/community/groups/${group.id}/events${past ? '?past=1' : ''}`), [group.id, past]);
  const [edit, setEdit] = useState<any>(undefined);
  const refresh = () => (void list.reload(), onChange());
  return (
    <>
      <div className="row" style={{ marginBottom: 12, alignItems: 'center' }}>
        <button className="btn" onClick={() => setEdit(null)}>
          + Event
        </button>
        <div className="seg">
          <button className={!past ? 'on' : ''} onClick={() => setPast(false)}>
            Upcoming
          </button>
          <button className={past ? 'on' : ''} onClick={() => setPast(true)}>
            Past
          </button>
        </div>
        <span className="muted small">Events appear in the group calendar with a “Join” link and calendar file (.ics).</span>
      </div>
      {list.data?.length ? (
        list.data.map((e) => (
          <div key={e.id} className="card row" style={{ alignItems: 'center' }}>
            <Icon name="calendars" />
            <div className="grow">
              <strong>{e.title}</strong>
              <div className="muted small">
                {dt(e.starts_at)} – {new Date(e.ends_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                {e.link ? ` · ${e.link}` : ''}
              </div>
            </div>
            <button className="btn small secondary" onClick={() => setEdit(e)}>
              Edit
            </button>
            <button className="btn small ghost" onClick={async () => confirmAsk(`Delete event “${e.title}”?`) && (await act(() => api.del(`/api/community/events/${e.id}`), 'Deleted')) && refresh()}>
              Delete
            </button>
          </div>
        ))
      ) : list.loading ? (
        <Spinner />
      ) : (
        <Empty>{past ? 'No past events.' : 'No events scheduled.'}</Empty>
      )}
      {edit !== undefined && <EventEditor group={group} event={edit} onClose={() => setEdit(undefined)} onDone={() => (setEdit(undefined), refresh())} />}
    </>
  );
}

// --- settings --------------------------------------------------------------------------------------------
function GroupSettings({ group, onSaved }: { group: any; onSaved: () => void }) {
  const [g, setG] = useState<any>(group);
  const courses = useCourses();
  const tags = useLoad(() => api.get<any[]>('/api/tags'), []);
  useEffect(() => setG(group), [group]);
  const a = g.access;
  const s = g.settings;
  const setA = (patch: any) => setG({ ...g, access: { ...a, ...patch } });
  const setS = (patch: any) => setG({ ...g, settings: { ...s, ...patch } });
  const more = communityMoreValues(s);
  const setLevel = (i: number, patch: any) => setS({ levels: s.levels.map((l: any, j: number) => (j === i ? { ...l, ...patch } : l)) });
  const save = async () => (await act(() => api.patch(`/api/community/groups/${group.id}`, { name: g.name, slug: g.slug, description: g.description, cover_image: g.cover_image, status: g.status, access: g.access, settings: g.settings }), "Saved")) && onSaved();
  return (
    <div className="grid2 course-settings">
      <div className="card">
        <h2>Group</h2>
        <Field label="Name">
          <Input value={g.name} onChange={(v) => setG({ ...g, name: v })} />
        </Field>
        <Field label="Address" hint={group.url}>
          <Input value={g.slug} onChange={(v) => setG({ ...g, slug: v })} />
        </Field>
        <Field label="Description" hint="Markdown; shown under “About this group” in the member area.">
          <Textarea value={g.description} onChange={(v) => setG({ ...g, description: v })} rows={4} />
        </Field>
        <Field label="Cover image">
          <ImagePicker value={g.cover_image} onChange={(v) => setG({ ...g, cover_image: v })} />
        </Field>
        <Field label="Status">
          <Select value={g.status} onChange={(v) => setG({ ...g, status: v })} options={[['active', 'Active'], ['archived', 'Archived (hidden from members)']]} />
        </Field>
      </div>
      <div className="card">
        <h2>Access</h2>
        <Field label="Who can see the group?">
          <Select value={a.mode} onChange={(v) => setA({ mode: v })} options={Object.entries(MODE_LABEL)} />
        </Field>
        {a.mode === 'join' && <p className="muted small">Members join through the public page. Configure tiers, prices, questions, and approvals in the “Join” tab.</p>}
        {a.mode === 'courses' && (
          <Field label="Participants in these courses">
            {(courses.data ?? []).length ? (
              <div className="check-list">
                {(courses.data ?? []).map((c) => (
                  <Check key={c.id} checked={a.course_ids.includes(c.id)} onChange={(on) => setA({ course_ids: on ? [...a.course_ids, c.id] : a.course_ids.filter((x: string) => x !== c.id) })} label={c.title} />
                ))}
              </div>
            ) : (
              <span className="muted small">No courses yet.</span>
            )}
          </Field>
        )}
        {a.mode === 'tags' && (
          <Field label="Contacts with any of these tags" hint="e.g. community — assigned through a form, purchase, or workflow. These contacts can sign in to the member area without a course.">
            <TagInput value={a.tags} onChange={(v) => setA({ tags: v })} suggestions={(tags.data ?? []).map((t) => t.name)} />
          </Field>
        )}
        {a.mode === 'all' && <p className="muted small">Anyone who can sign in to the member area (active course access or access to another group through a tag or course).</p>}
        <MoreFields id="community-moderation" label="Moderation" values={more.moderation}>
          <h2>Moderation</h2>
          <Field label="Word filter" hint="Matches whole words, case-insensitive. Use word* to match words that start with it.">
            <TagInput value={s.word_filter} onChange={(v) => setS({ word_filter: v })} placeholder="Word + Enter" />
          </Field>
          <Field label="Matches">
            <Select value={s.filter_mode} onChange={(v) => setS({ filter_mode: v })} options={[['mask', 'Replace with ***'], ['block', 'Reject post']]} />
          </Field>
          <div className="grid3">
            <Field label="Posts per hour" hint="per member; 0 = unlimited">
              <Input type="number" min={0} value={s.posts_per_hour} onChange={(v) => setS({ posts_per_hour: Number(v) })} />
            </Field>
            <Field label="Comments per hour" hint="per member; 0 = unlimited">
              <Input type="number" min={0} value={s.comments_per_hour} onChange={(v) => setS({ comments_per_hour: Number(v) })} />
            </Field>
            <Field label="Auto-hide at" hint="reports; 0 = never">
              <Input type="number" min={0} value={s.auto_hide_reports} onChange={(v) => setS({ auto_hide_reports: Number(v) })} />
            </Field>
          </div>
        </MoreFields>
      </div>
      <div style={{ gridColumn: '1 / -1' }}>
        <MoreFields id="community-points" label="Points & levels" values={more.points}>
          <div className="card">
            <h2>Points & levels</h2>
            <div className="grid3">
              <Field label="Points per post">
                <Input type="number" min={0} value={s.points.post} onChange={(v) => setS({ points: { ...s.points, post: Number(v) } })} />
              </Field>
              <Field label="Points per comment">
                <Input type="number" min={0} value={s.points.comment} onChange={(v) => setS({ points: { ...s.points, comment: Number(v) } })} />
              </Field>
              <Field label="Points per like received">
                <Input type="number" min={0} value={s.points.like} onChange={(v) => setS({ points: { ...s.points, like: Number(v) } })} />
              </Field>
            </div>
            <div className="cm-levels">
              {s.levels.map((l: any, i: number) => (
                <div key={i} className="cm-level">
                  <span className="muted small">Level {i + 1}</span>
                  <Input value={l.name} onChange={(v) => setLevel(i, { name: v })} aria-label={`Name Level ${i + 1}`} />
                  <Input type="number" min={0} disabled={i === 0} value={l.points} onChange={(v) => setLevel(i, { points: Number(v) })} aria-label={`Points for level ${i + 1}`} />
                </div>
              ))}
            </div>
            <h3 style={{ margin: '14px 0 6px' }}>Unlock a course at a level (optional)</h3>
            {s.level_unlocks.map((u: any, i: number) => (
              <div key={i} className="row" style={{ alignItems: 'center', marginBottom: 6 }}>
                <div style={{ width: 160 }}>
                  <Select value={String(u.level)} onChange={(v) => setS({ level_unlocks: s.level_unlocks.map((x: any, j: number) => (j === i ? { ...x, level: Number(v) } : x)) })} options={s.levels.map((l: any, j: number) => [String(j + 1), `ab ${l.name}`] as [string, string])} />
                </div>
                <div className="grow">
                  <Select value={u.course_id} onChange={(v) => setS({ level_unlocks: s.level_unlocks.map((x: any, j: number) => (j === i ? { ...x, course_id: v } : x)) })} placeholder="Choose a course…" options={(courses.data ?? []).map((c) => [c.id, c.title])} />
                </div>
                <button className="icon-btn" onClick={() => setS({ level_unlocks: s.level_unlocks.filter((_: any, j: number) => j !== i) })} aria-label="Remove">
                  ✕
                </button>
              </div>
            ))}
            <button className="btn small secondary" onClick={() => setS({ level_unlocks: [...s.level_unlocks, { level: Math.min(3, s.levels.length), course_id: '' }] })}>
              + Add unlock
            </button>
            <p className="muted small">Members who reach this level get access to the course (source: “Community level”). The “Level reached” workflow trigger also runs.</p>
          </div>
        </MoreFields>
      </div>
      <div className="actions" style={{ gridColumn: '1 / -1' }}>
        <button className="btn" onClick={save}>
          Save
        </button>
        <button className="btn danger" onClick={async () => confirmAsk(`Delete group “${group.name}” with all posts, points, and events?`) && (await act(() => api.del(`/api/community/groups/${group.id}`), 'Group deleted')) && navigate('community')}>
          Delete group
        </button>
      </div>
    </div>
  );
}

export function CommunityGroup({ id }: { id: string }) {
  const g = useLoad(() => api.get(`/api/community/groups/${id}`), [id]);
  const [tab, setTab] = useState('posts');
  if (g.error) return <Empty action={<Link to="community" className="btn">Back to community</Link>}>{g.error}</Empty>;
  if (!g.data) return <Spinner />;
  const group = g.data;
  const reload = () => void g.reload();
  return (
    <>
      <PageHead
        title={group.name}
        sub={
          <>
            <Badge tone={group.status === 'active' ? 'green' : 'gray'}>{group.status === 'active' ? "Active" : "Archived"}</Badge> · {group.members} members · {group.posts} posts ·{' '}
            <a href={group.url} target="_blank" rel="noreferrer">
              in the member portal ↗
            </a>
          </>
        }
      >
        <Link to="community" className="btn secondary">
          ← Back to community
        </Link>
      </PageHead>
      <Tabs
        tabs={[
          ['posts', 'Posts'],
          ['reports', `Reports${group.open_reports ? ` (${group.open_reports})` : ''}`],
          ['channels', "Channels"],
          ['members', `Members (${group.members})`],
          ['events', "Appointments"],
          ['leaderboard', 'Leaderboard'],
          ['join', 'Join'],
          ['stats', "Numbers"],
          ['growth', 'Growth'],
          ['engage', 'Engagement'],
          ['messages', "Messages"],
          ['settings', "Settings"],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'posts' && <Posts group={group} onChange={reload} />}
      {tab === 'reports' && <Reports groupId={group.id} onChange={reload} />}
      {tab === 'channels' && <Channels group={group} reload={reload} />}
      {tab === 'members' && <Members group={group} onChange={reload} />}
      {tab === 'events' && <Events group={group} onChange={reload} />}
      {tab === 'leaderboard' && <Leaderboard group={group} />}
      {tab === 'join' && <JoinTab group={group} onChange={reload} />}
      {tab === 'stats' && <StatsTab group={group} />}
      {tab === 'growth' && <GrowthTab group={group} onChange={reload} />}
      {tab === 'engage' && <EngageTab group={group} onChange={reload} />}
      {tab === 'messages' && <MessagesTab group={group} onChange={reload} />}
      {tab === 'settings' && <GroupSettings group={group} onSaved={reload} />}
    </>
  );
}

// --- used by other pages -------------------------------------------------------------------------------

/** Filters for community workflow triggers: group and the level for “Level reached.” */
export function CommunityTriggerFilter({ type, config, set }: { type: string; config: any; set: (patch: any) => void }) {
  const groups = useGroups();
  return (
    <>
      <Field label="Group">
        <Select value={config.group_id} onChange={(v) => set({ group_id: v })} placeholder="Any group" options={(groups.data ?? []).map((g) => [g.id, g.name])} />
      </Field>
      {type === 'community.level_reached' && (
        <Field label="Level (leave blank for any)">
          <Input type="number" min={1} value={config.level} onChange={(v) => set({ level: v })} placeholder="e.g. 3" />
        </Field>
      )}
    </>
  );
}

