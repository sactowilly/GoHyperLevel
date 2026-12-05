import { useState } from 'react';
import { Icon } from '../icons';
import { api, dt } from '../api';
import { Badge, Check, Empty, Field, Input, Link, Modal, PageHead, Select, Spinner, Stat, TagInput, Textarea, act, confirmAsk, useLoad } from '../ui';
import { Callout, Fold, Item, Panel, StatusBadge } from './CreatorKit';
import { SortableGrid } from '../sortable/Sortable';

/**
 * Kommentar-zu-DM: someone comments a keyword under a post or reel (Instagram, Facebook) or answers a story with one – HyperLevel
 * answers publicly (rotating texts), sends a private message with a link and buttons, creates the contact, tags it and starts a
 * workflow. Docs: docs/comment-to-dm.md (Meta app permissions, review, limits).
 */

const PLATFORM: [string, string][] = [
  ['instagram', 'Instagram'],
  ['facebook', 'Facebook'],
  ['both', 'Instagram and Facebook'],
];
const MODE: [string, string][] = [
  ['contains', 'contains the keyword (whole word)'],
  ['exact', 'is exactly the keyword'],
  ['any', 'any comment'],
];
const platformLabel = (p: string) => (p === 'facebook' ? 'Facebook' : p === 'both' ? 'Instagram + Facebook' : 'Instagram');

type Rule = {
  id?: string;
  name: string;
  kind: 'comment' | 'story_reply';
  platform: string;
  scope: 'all' | 'post';
  media_id: string;
  media_label: string;
  keywords: string[];
  match_mode: string;
  public_replies: string[];
  dm_text: string;
  link_url: string;
  link_label: string;
  buttons: { type: 'reply' | 'url'; title: string; value: string }[];
  tags: string[];
  workflow_id: string;
  max_per_hour: number;
  once_per_person: boolean;
  enabled: boolean;
};
const blank = (): Rule => ({ name: '', kind: 'comment', platform: 'instagram', scope: 'all', media_id: '', media_label: '', keywords: [], match_mode: 'contains', public_replies: ['Check your messages — I sent you the link!'], dm_text: '', link_url: '', link_label: 'Open now', buttons: [], tags: [], workflow_id: '', max_per_hour: 60, once_per_person: true, enabled: true });

function RuleDialog({ rule, onClose, onSaved }: { rule?: any; onClose: () => void; onSaved: () => void }) {
  const [r, setR] = useState<Rule>(rule ? { ...blank(), ...rule } : blank());
  const [media, setMedia] = useState<any[] | null>(null);
  const [mediaErr, setMediaErr] = useState('');
  const workflows = useLoad(() => api.get<any[]>('/api/workflows'), []);
  const set = (p: Partial<Rule>) => setR({ ...r, ...p });
  const story = r.kind === 'story_reply';
  const loadMedia = async () => {
    setMediaErr('');
    try {
      setMedia(await api.get(`/api/ig-comments/media?platform=${r.platform === 'facebook' ? 'facebook' : 'instagram'}`));
    } catch (e) {
      setMedia([]);
      setMediaErr((e as Error).message);
    }
  };
  const problem =
    r.match_mode !== 'any' && !r.keywords.length
      ? 'Add at least one keyword, or choose “any comment.”'
      : !r.dm_text.trim() && !r.link_url.trim() && !r.buttons.length
        ? 'The direct message needs text, a link, or a button.'
        : r.scope === 'post' && !r.media_id.trim()
          ? 'Choose a post or enter its ID.'
          : '';
  const save = async () => {
    const body = { ...r, public_replies: r.public_replies.map((x) => x.trim()).filter(Boolean), buttons: r.buttons.filter((b) => b.title.trim()) };
    if (await act(() => (rule ? api.patch(`/api/ig-comments/rules/${rule.id}`, body) : api.post('/api/ig-comments/rules', body)), 'Rule saved')) {
      onSaved();
      onClose();
    }
  };
  const setBtn = (i: number, p: Partial<Rule['buttons'][number]>) => set({ buttons: r.buttons.map((b, j) => (j === i ? { ...b, ...p } : b)) });
  return (
    <Modal
      title={rule ? `Rule: ${rule.name}` : 'New rule'}
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={!!problem} title={problem} onClick={save} data-tour="igc-save">
            Save
          </button>
        </>
      }
    >
      <div className="cr-form-row">
        <Field label="Name (optional)">
          <Input value={r.name} onChange={(v) => set({ name: v })} maxLength={120} placeholder="Keyword “Guide”" />
        </Field>
        <Field label="Trigger">
          <Select value={r.kind} onChange={(v) => set({ kind: v as Rule['kind'], ...(v === 'story_reply' ? { platform: 'instagram', scope: 'all' as const } : {}) })} options={[['comment', 'Comment on a post or reel'], ['story_reply', 'Reply to an Instagram story']]} />
        </Field>
      </div>
      <div className="cr-form-row" data-tour="igc-where">
        {!story && (
          <Field label="Platform">
            <Select value={r.platform} onChange={(v) => set({ platform: v, media_id: '', media_label: '' })} options={PLATFORM} />
          </Field>
        )}
        {!story && (
          <Field label="Which post?">
            <Select value={r.scope} onChange={(v) => set({ scope: v as Rule['scope'] })} options={[['all', 'All posts and reels'], ['post', 'One specific post']]} />
          </Field>
        )}
      </div>
      {!story && r.scope === 'post' && (
        <Field label="Post" hint="Load your recent posts and choose one, or enter its ID manually.">
          <div className="cr-line">
            <Input value={r.media_id} className="grow" onChange={(v) => set({ media_id: v.trim(), media_label: '' })} placeholder="Post or reel ID" />
            <button type="button" className="btn secondary" onClick={loadMedia}>
              Load posts
            </button>
          </div>
          {r.media_label && <small className="muted">Selected: {r.media_label}</small>}
          {mediaErr && <p className="cr-err">{mediaErr}</p>}
          {media && media.length > 0 && (
            <div className="cr-list" style={{ marginTop: 8 }}>
              {media.map((m) => (
                <Item key={m.id} onClick={() => set({ media_id: m.id, media_label: m.label })}>
                  <strong>{m.label || m.type}</strong>
                  <div className="cr-sub">
                    {m.type} · {m.at ? dt(m.at) : ''}
                  </div>
                </Item>
              ))}
            </div>
          )}
        </Field>
      )}
      <div className="cr-form-row" data-tour="igc-keywords">
        <Field label="Keyword match …">
          <Select value={r.match_mode} onChange={(v) => set({ match_mode: v })} options={MODE} />
        </Field>
      </div>
      {r.match_mode !== 'any' && (
        <Field label="Keywords *" hint="Case, accents, punctuation, and emojis do not matter. Press Enter to add each keyword.">
          <TagInput value={r.keywords} onChange={(v) => set({ keywords: v })} placeholder="z. B. guide" />
        </Field>
      )}
      {!story && (
        <Field label="Public reply under the comment (rotates)" hint="Replies rotate in order. Repeating the same text under many comments may be treated as spam. Leave blank for no public reply.">
          <div className="cr-lines" data-tour="igc-public">
            {r.public_replies.map((t, i) => (
              <div className="cr-line" key={i}>
                <Input value={t} className="grow" onChange={(v) => set({ public_replies: r.public_replies.map((x, j) => (j === i ? v : x)) })} maxLength={300} placeholder="Check your DMs 📬" />
                <button type="button" className="btn small ghost" aria-label="Remove answer" onClick={() => set({ public_replies: r.public_replies.filter((_, j) => j !== i) })}>
                  ✕
                </button>
              </div>
            ))}
            {r.public_replies.length < 10 && (
              <button type="button" className="btn small secondary" style={{ alignSelf: 'flex-start' }} onClick={() => set({ public_replies: [...r.public_replies, ''] })}>
                + Add reply
              </button>
            )}
          </div>
        </Field>
      )}
      <h4 style={{ margin: '14px 0 8px' }}>Direct message</h4>
      <Field label="Text" hint={story ? 'This goes to the conversation where the person replied to your story.' : 'Meta allows one private reply per comment. Their reply opens the 24-hour messaging window.'}>
        <Textarea value={r.dm_text} onChange={(v) => set({ dm_text: v })} rows={3} maxLength={1000} placeholder="Here is your guide — enjoy!" data-tour="igc-dm" />
      </Field>
      <div className="cr-form-row">
        <Field label="Link (https)">
          <Input value={r.link_url} onChange={(v) => set({ link_url: v })} placeholder="https://…/guide.pdf" />
        </Field>
        <Field label="Link button label">
          <Input value={r.link_label} onChange={(v) => set({ link_label: v })} maxLength={20} />
        </Field>
      </div>
      <Field label="Additional buttons (up to 3 total)" hint="Reply buttons send their text back as a message, starting a conversation or another automation.">
        <div className="cr-lines">
          {r.buttons.map((b, i) => (
            <div className="cr-line" key={i}>
              <Select value={b.type} onChange={(v) => setBtn(i, { type: v as 'reply' | 'url' })} options={[['reply', 'Reply'], ['url', 'Link']]} />
              <Input value={b.title} className="grow" onChange={(v) => setBtn(i, { title: v })} maxLength={20} placeholder="Label" />
              <Input value={b.value} className="grow" onChange={(v) => setBtn(i, { value: v })} placeholder={b.type === 'url' ? 'https://…' : 'Antworttext (leer = Beschriftung)'} />
              <button type="button" className="btn small ghost" aria-label="Remove button" onClick={() => set({ buttons: r.buttons.filter((_, j) => j !== i) })}>
                ✕
              </button>
            </div>
          ))}
          {r.buttons.length + (r.link_url ? 1 : 0) < 3 && (
            <button type="button" className="btn small secondary" style={{ alignSelf: 'flex-start' }} onClick={() => set({ buttons: [...r.buttons, { type: 'reply', title: '', value: '' }] })}>
              + Button
            </button>
          )}
        </div>
      </Field>
      <div className="cr-callout info" style={{ maxWidth: 420 }} aria-label="Message preview" data-tour="igc-preview">
        <strong className="small">Preview</strong>
        <p style={{ margin: '6px 0' }}>{r.dm_text || (r.link_url ? r.link_label : 'Hello!')}</p>
        <div className="cr-chips" style={{ marginBottom: 0 }}>
          {r.link_url && <span className="badge blue">🔗 {r.link_label || 'Open now'}</span>}
          {r.buttons.filter((b) => b.title).map((b, i) => (
            <span key={i} className="badge purple">
              {b.type === 'url' ? '🔗 ' : ''}
              {b.title}
            </span>
          ))}
        </div>
      </div>
      <h4 style={{ margin: '14px 0 8px' }}>After the reply</h4>
      <Field label="Contact tags" hint="The person is created as a contact (or matched to an existing one) and gets these tags.">
        <TagInput value={r.tags} onChange={(v) => set({ tags: v })} placeholder="z. B. lead-magnet" />
      </Field>
      <Field label="Start a workflow (optional)" hint="Active workflows only. The “Comment keyword matched” trigger starts the next steps.">
        <Select value={r.workflow_id} onChange={(v) => set({ workflow_id: v })} options={(workflows.data ?? []).filter((w) => w.status === 'active').map((w) => [w.id, w.name] as [string, string])} placeholder="None" />
      </Field>
      <div className="cr-form-row">
        <Field label="Maximum per hour" hint="Helps prevent spam restrictions (1–700)">
          <Input type="number" min={1} max={700} value={r.max_per_hour} onChange={(v) => set({ max_per_hour: Math.max(1, Math.min(700, Number(v) || 60)) })} />
        </Field>
      </div>
      <Check checked={r.once_per_person} onChange={(v) => set({ once_per_person: v })} label="Send each person the direct message only once" />
      <Check checked={r.enabled} onChange={(v) => set({ enabled: v })} label="Rule is active" />
    </Modal>
  );
}

function TestBox({ rules }: { rules: number }) {
  const [text, setText] = useState('');
  const [platform, setPlatform] = useState('instagram');
  const [res, setRes] = useState<any>(null);
  const run = async () => {
    const r = await act(() => api.post('/api/ig-comments/test', { text, platform }));
    if (r) setRes(r);
  };
  return (
    <Panel title="Test a rule" sub="Write a sample comment. Nothing will be sent." tour="igc-test">
      <div className="cr-form-row">
        <Field label="Comment">
          <Input value={text} onChange={setText} placeholder="Guide please 🙏" onKeyDown={(e) => e.key === 'Enter' && text && void run()} />
        </Field>
        <Field label="Platform">
          <Select value={platform} onChange={setPlatform} options={[['instagram', 'Instagram'], ['facebook', 'Facebook']]} />
        </Field>
      </div>
      <button className="btn secondary" disabled={!text.trim() || !rules} onClick={run}>
        Test
      </button>
      {res &&
        (res.match ? (
          <Callout tone="info">
            <p>
              <strong>Match: {res.rule.name}</strong> (keyword “{res.keyword}”)
            </p>
            {res.public_reply && <p className="small">Public reply: “{res.public_reply}”</p>}
            <p className="small">Direct message: “{res.dm.text}”{res.dm.buttons.length ? ` · Buttons: ${res.dm.buttons.map((b: any) => b.title).join(', ')}` : ''}</p>
            {res.tags.length > 0 && <p className="small">Tags: {res.tags.join(', ')}</p>}
          </Callout>
        ) : (
          <Callout tone="warn">No match — this comment does not trigger a rule.</Callout>
        ))}
    </Panel>
  );
}

export function CommentDm() {
  const status = useLoad(() => api.get('/api/ig-comments/status'), []);
  const rules = useLoad(() => api.get<any[]>('/api/ig-comments/rules'), []);
  const events = useLoad(() => api.get<any[]>('/api/ig-comments/events?limit=30'), []);
  const [editing, setEditing] = useState<any>(null);
  const [sub, setSub] = useState<Record<string, { ok: boolean; info?: string; error?: string }> | null>(null);
  const s = status.data;
  const connected = !!(s?.instagram.configured || s?.facebook.configured);
  const refresh = () => {
    rules.reload();
    events.reload();
    status.reload();
  };
  const toggle = async (r: any) => {
    if (await act(() => api.patch(`/api/ig-comments/rules/${r.id}`, { enabled: !r.enabled }))) rules.reload();
  };
  const remove = async (r: any) => {
      if (!confirmAsk(`Delete the rule “${r.name}”?`)) return;
      if (await act(() => api.del(`/api/ig-comments/rules/${r.id}`), 'Rule deleted')) refresh();
  };
  const subscribe = async () => {
    const r = await act(() => api.post('/api/ig-comments/subscribe'));
    if (r) setSub(r.results);
  };
  return (
    <div className="cr cr-igc">
      <PageHead title="Comment to DM" sub="When someone comments “Guide” on your post, reply publicly, send a private link, create the contact, and start a workflow.">
        <button className="btn" data-tour="igc-new" disabled={!connected} onClick={() => setEditing({})}>
          <Icon name="instagram" /> New rule
        </button>
      </PageHead>
      {s && !connected && (
        <Callout tone="warn" tour="igc-connect">
          <strong>Instagram or Facebook is not connected yet.</strong> Add the page ID, page token, and Instagram account under <Link to="settings/channels">Settings → Channels</Link>. The required Meta app permissions are listed in the setup guide.
        </Callout>
      )}
      <SortableGrid id="igc-stats" className="stats" data-tour="igc-stats">
        <Stat label="Matches (7 days)" value={s?.last_7_days.matches ?? '–'} />
        <Stat label="Direct messages sent" value={s?.last_7_days.dms ?? '–'} />
        <Stat label="Failed" value={s?.last_7_days.failed ?? '–'} sub={s?.last_7_days.failed ? 'See “Recent activity” for details' : undefined} />
        <Stat label="Gebremst (Limit)" value={s?.last_7_days.rate_limited ?? '–'} />
      </SortableGrid>
      <div className="cr-panels two">
        <Panel title="Rules" sub="The first matching rule wins. A rule for a specific post takes priority over one for all posts." tour="igc-rules" wide>
          {rules.loading && !rules.data ? (
            <Spinner />
          ) : rules.data?.length ? (
            <div className="cr-list">
              {rules.data.map((r) => (
                <Item
                  key={r.id}
                  tone={r.enabled ? undefined : undefined}
                  onClick={() => setEditing(r)}
                  side={
                    <>
                      <Badge tone={r.enabled ? 'green' : 'gray'}>{r.enabled ? 'Active' : 'Off'}</Badge>
                      <button
                        className="btn small secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          void toggle(r);
                        }}
                      >
                        {r.enabled ? "Turn off" : 'Turn on'}
                      </button>
                      <button
                        className="btn small ghost danger-text"
                        onClick={(e) => {
                          e.stopPropagation();
                          void remove(r);
                        }}
                      >
                        Delete
                      </button>
                    </>
                  }
                >
                  <strong>{r.name}</strong> <span className="muted">· {r.kind === 'story_reply' ? 'Story reply' : platformLabel(r.platform)}{r.scope === 'post' ? ` · ${r.media_label || r.media_id}` : ''}</span>
                  <div className="cr-sub">
                    {r.match_mode === 'any' ? 'Any comment' : r.keywords.map((k: string) => `“${k}”`).join(', ')} → {r.dm_text ? `“${r.dm_text.slice(0, 70)}${r.dm_text.length > 70 ? '…' : ''}”` : r.link_url}
                  </div>
                  <div className="cr-sub">
                    {r.stats.matches} matches · {r.stats.dms} messages · {r.stats.replies} public replies{r.stats.failed ? ` · ${r.stats.failed} errors` : ''}
                    {r.stats.last_at ? ` · last ${dt(r.stats.last_at)}` : ''}
                  </div>
                </Item>
              ))}
            </div>
          ) : (
            <Empty action={connected ? <button className="btn" onClick={() => setEditing({})}>Create your first rule</button> : undefined}>No rules yet.</Empty>
          )}
        </Panel>
        <TestBox rules={rules.data?.length ?? 0} />
        <Panel title="Meta connection" sub="Comments arrive through your Meta app webhook." tour="igc-connection">
          <div className="cr-list">
            <Item side={<Badge tone={s?.instagram.configured ? 'green' : 'gray'}>{s?.instagram.configured ? 'Connected' : 'Not connected'}</Badge>}>
              <strong>Instagram</strong>
              <div className="cr-sub">{s?.instagram.username ? `@${s.instagram.username}` : s?.instagram.account_id || '–'}</div>
            </Item>
            <Item side={<Badge tone={s?.facebook.configured ? 'green' : 'gray'}>{s?.facebook.configured ? 'Connected' : 'Not connected'}</Badge>}>
              <strong>Facebook page</strong>
              <div className="cr-sub">{s?.facebook.page_name || s?.facebook.page_id || '–'}</div>
            </Item>
          </div>
          <div className="actions" style={{ margin: '12px 0' }}>
            <button className="btn secondary" disabled={!connected} onClick={subscribe} data-tour="igc-subscribe">
              Subscribe to comments
            </button>
          </div>
          {sub && (
            <Callout tone={Object.values(sub).every((x) => x.ok) ? 'info' : 'warn'}>
              {Object.entries(sub).map(([k, v]) => (
                <p key={k}>
                  <strong>{k === 'instagram' ? 'Instagram' : 'Facebook'}:</strong> {v.ok ? v.info : v.error}
                </p>
              ))}
            </Callout>
          )}
          <Fold title="Webhook and permissions">
            <p className="small">
              Callback URL in the Meta app (Webhooks): <span className="cr-code">{s?.webhook_url}</span>
            </p>
            <p className="small">
              <strong>Instagram:</strong> Fields {s?.webhook_fields.instagram.join(', ')} · Permissions {s?.permissions.instagram.join(', ')}
            </p>
            <p className="small">
              <strong>Facebook page:</strong> Fields {s?.webhook_fields.page.join(', ')} · Permissions {s?.permissions.facebook.join(', ')}
            </p>
            <p className="small muted">Other people's accounts require “Advanced Access” (App Review). Developer mode is enough for your own account.</p>
          </Fold>
          <Fold title="Meta policies">
            <ul className="small" style={{ margin: 0, paddingLeft: 20 }}>
              {(s?.policy ?? []).map((p: string) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </Fold>
        </Panel>
        <Panel title="Recent activity" sub="What happened to recent comments." wide tour="igc-events">
          {events.data?.length ? (
            <div className="cr-list">
              {events.data.map((e) => (
                <Item key={e.id} tone={e.status === 'failed' ? 'bad' : e.status === 'rate_limited' ? 'warn' : undefined} side={<StatusBadge status={e.status} />}>
                  <strong>{e.from_username ? `@${e.from_username}` : e.from_name || "Unknown"}</strong> · „{String(e.text).slice(0, 90)}“
                  <div className="cr-sub">
                    {e.rule_name || 'Rule deleted'} · {e.platform === 'facebook' ? 'Facebook' : 'Instagram'}
                    {e.kind === 'story_reply' ? ' (story)' : ''} · {dt(e.created_at)} · DM: {e.dm_status === 'sent' ? 'Sent' : e.dm_status === 'skipped' ? 'Already received' : e.dm_status === 'failed' ? "Error" : '–'}
                    {e.public_status ? ` · Reply: ${e.public_status === 'sent' ? 'Sent' : "Error"}` : ''}
                  </div>
                  {e.error && <div className="cr-sub" style={{ color: 'var(--red)' }}>{e.error}</div>}
                </Item>
              ))}
            </div>
          ) : (
            <Empty>No comments have matched a rule yet.</Empty>
          )}
        </Panel>
      </div>
      {editing && <RuleDialog rule={editing.id ? editing : undefined} onClose={() => setEditing(null)} onSaved={refresh} />}
    </div>
  );
}
