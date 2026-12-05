import { useEffect, useMemo, useState } from 'react';
import { ago, api } from '../api';
import { Icon, type IconName } from '../icons';
import { useSession } from '../session';
import { Badge, Check, Copy, Empty, Field, Input, Link, MergeHint, Modal, Select, Spinner, Textarea, act, confirmAsk, toast, useLoad } from '../ui';
import { ChannelAvatar } from './Social';

/**
 * Video Studio: content recycling (tab "Recycling" of a finished job), the Autopilot (feeds →
 * shorts → planner) and the workflow step "Video recyceln". The AI writes, people decide: every
 * piece stays a suggestion until someone clicks “Apply.”
 */

type Tone = 'gray' | 'green' | 'red' | 'blue' | 'yellow' | 'purple';
export const RECYCLE_KINDS: [string, string, IconName][] = [
  ['blog', 'Blog post', 'blog'],
  ['newsletter', 'Newsletter', 'email'],
  ['linkedin', 'LinkedIn post', 'social'],
  ['x_thread', 'X-Thread', 'hash'],
  ['instagram', 'Instagram-Caption', 'instagram'],
  ['facebook', 'Facebook post', 'social'],
  ['youtube', 'YouTube description and 10 titles', 'play'],
  ['shownotes', 'Podcast show notes', 'mic'],
  ['community', 'Community post', 'community'],
  ['lesson', 'Lesson teaser', 'courses'],
];
const ICON = Object.fromEntries(RECYCLE_KINDS.map(([k, , i]) => [k, i])) as Record<string, IconName>;
const PLATFORMS: Record<string, string[]> = { linkedin: ['linkedin', 'linkedin-page'], x_thread: ['x'], instagram: ['instagram', 'instagram-standalone'], facebook: ['facebook'] };
const STATUS: Record<string, [string, Tone]> = { generating: ['Generating…', 'blue'], ready: ['Suggestion', 'yellow'], applied: ["Applied", 'green'], failed: ["Failed", 'red'] };
const DAYS: [string, string][] = [
  ['mon', "Mon"],
  ['tue', "Tue"],
  ['wed', "Wed"],
  ['thu', "Thu"],
  ['fri', "Fri"],
  ['sat', "Sat"],
  ['sun', "Sun"],
];

interface Kind {
  key: string;
  label: string;
  available: boolean;
  reason: string;
}
interface Item {
  id: string;
  job_id: string;
  kind: string;
  label: string;
  status: string;
  content: any;
  text: string;
  error: string | null;
  edited: number;
  origin: string;
  applied_label: string | null;
  applied_url: string | null;
  applied_at: string | null;
  updated_at: string;
}
interface Targets {
  funnels: { id: string; name: string }[];
  groups: { id: string; name: string }[];
  courses: { id: string; title: string; lessons: { id: string; title: string }[] }[];
  channels: any[];
}
interface RecycleData {
  kinds: Kind[];
  ai: string | null;
  languages: Record<string, string>;
  items: Item[];
  targets?: Targets;
  public_base: boolean;
  youtube: boolean;
}

function usePoll(active: boolean, reload: () => unknown, ms = 3000) {
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => void reload(), ms);
    return () => clearInterval(t);
  }, [active, reload, ms]);
}

function AiHint({ text }: { text: string }) {
  const session = useSession();
  return (
    <p className="vs-warn">
      {text} Recycling uses the AI assistant to generate content.
      {session.user.role === 'admin' ? <Link to="settings/ai">Set up the AI assistant</Link> : <span>Ask your agency to set it up.</span>}
    </p>
  );
}

// --- Recycling tab ---------------------------------------------------------------------------------

export function Recycling({ job }: { job: any }) {
  const r = useLoad(() => api.get<RecycleData>(`/api/video-studio/jobs/${job.id}/recycle`), [job.id]);
  const d = r.data;
  const generating = !!d?.items.some((i) => i.status === 'generating');
  usePoll(generating, r.reload);
  const [pick, setPick] = useState<string[] | null>(null);
  const [lang, setLang] = useState('en');
  const [edit, setEdit] = useState<Item | null>(null);
  const focus = useMemo(() => new URLSearchParams(location.search).get('item'), []);
  useEffect(() => {
    if (focus && d) document.getElementById(`item-${focus}`)?.scrollIntoView({ block: 'center' });
  }, [focus, !!d]);
  if (job.status !== 'completed') return <Empty>Recycling is available when the job is complete.</Empty>;
  if (r.error) return <Empty>{r.error}</Empty>;
  if (!d) return <Spinner />;
  const avail = d.kinds.filter((k) => k.available).map((k) => k.key);
  const done = new Set(d.items.map((i) => i.kind));
  const chosen = pick ?? avail.filter((k) => !done.has(k));
  const start = async (kinds: string[]) => {
    const res = await act(() => api.post(`/api/video-studio/jobs/${job.id}/recycle`, { kinds, language: lang }), 'AI is generating content. This may take a minute or two.');
    if (res) {
      setPick([]);
      await r.reload();
    }
  };
  const toggle = (k: string, on: boolean) => setPick(on ? [...chosen, k] : chosen.filter((x) => x !== k));
  return (
    <div className="vr">
      <div className="card vr-start" data-tour="vr-start">
        <h2>
          <Icon name="sparkles" /> Create content from this video…
        </h2>
        <p className="muted small">
          The AI assistant creates content from the transcript and best clips. Nothing is published until you click <strong>Apply</strong> on an item. Each item counts as one AI request.
        </p>
        {d.ai && <AiHint text={d.ai} />}
        <div className="vr-kinds">
          {d.kinds.map((k) => (
            <label key={k.key} className={`vr-kind${k.available ? '' : ' off'}${chosen.includes(k.key) ? ' on' : ''}`} title={k.reason || undefined}>
              <input type="checkbox" disabled={!k.available} checked={chosen.includes(k.key)} onChange={(e) => toggle(k.key, e.target.checked)} />
              <Icon name={ICON[k.key] ?? 'sparkles'} />
              <span>
                {k.label}
                {done.has(k.key) && k.available && <small className="muted">Already generated</small>}
                {!k.available && <small className="muted">{k.reason}</small>}
              </span>
            </label>
          ))}
        </div>
        <div className="vs-inline">
          <Select value={lang} onChange={setLang} options={Object.entries(d.languages)} />
          <button className="btn" disabled={!!d.ai || !chosen.length || generating} onClick={() => start(chosen)}>
            <Icon name="sparkles" /> {!chosen.length ? 'Select content' : chosen.length === 1 ? 'Generate 1 item' : `Generate ${chosen.length} items`}
          </button>
          {generating && <span className="muted small">Generating – the list refreshes automatically</span>}
        </div>
        {!d.public_base && <p className="muted small vr-note">Clips in blog posts, newsletters, and lessons link to HyperLevel. HyperLevel must be publicly accessible over HTTPS for readers to view them.</p>}
      </div>
      {d.items.length ? (
        <div className="vr-items" data-tour="vr-items">
          {d.items.map((i) => (
            <RecycleItem key={i.id} item={i} data={d} focus={focus === i.id} onEdit={() => setEdit(i)} onChange={r.reload} onRegenerate={() => start([i.kind])} />
          ))}
        </div>
      ) : (
        <Empty>Nothing generated yet. Select content above to get started.</Empty>
      )}
      {edit && <EditItem item={edit} onClose={() => setEdit(null)} onSaved={() => (setEdit(null), r.reload())} />}
    </div>
  );
}

function RecycleItem({ item, data, focus, onEdit, onChange, onRegenerate }: { item: Item; data: RecycleData; focus: boolean; onEdit: () => void; onChange: () => void; onRegenerate: () => void }) {
  const busy = item.status === 'generating';
  const [label, tone] = STATUS[item.status] ?? [item.status, 'gray'];
  const regen = () => {
    if ((item.edited || item.status === 'applied') && !confirmAsk(item.status === 'applied' ? 'Regenerate? The applied content stays where it is; the new text will appear here.' : 'Regenerate? Your edits will be replaced.')) return;
    onRegenerate();
  };
  const del = async () => {
    if (confirmAsk(`Remove “${item.label}” from recycling? Previously applied content will remain.`) && (await act(() => api.del(`/api/video-studio/recycle/${item.id}`), "Removed"))) onChange();
  };
  return (
    <div className={`card vr-item${focus ? ' focus' : ''}`} id={`item-${item.id}`}>
      <div className="vr-item-head">
        <span className="vs-job-icon">
          <Icon name={ICON[item.kind] ?? 'sparkles'} />
        </span>
        <div className="vr-item-title">
          <strong>{item.label}</strong>
          <span className="muted small">
            {ago(item.updated_at)}
            {item.origin && item.origin !== 'manuell' ? ` · via ${item.origin}` : ''}
            {item.edited ? ' · edited' : ''}
          </span>
        </div>
        <Badge tone={tone}>{label}</Badge>
      </div>
      {busy ? (
        <div className="vr-busy">
          <Spinner /> <span className="muted small">AI is generating…</span>
        </div>
      ) : item.text ? (
        <Preview item={item} />
      ) : null}
      {item.status === 'failed' && item.error && <p className="vs-error-text small">{item.error}</p>}
      {(item.status === 'ready' || item.status === 'applied') && <Apply item={item} data={data} onDone={onChange} />}
      <div className="vr-item-actions">
        <button className="btn small secondary" onClick={onEdit} disabled={busy}>
          <Icon name="edit" /> Edit
        </button>
        {item.text && <Copy text={item.text} />}
        <button className="btn small ghost" onClick={regen} disabled={busy || !!data.ai}>
          <Icon name="refresh" /> Regenerate
        </button>
        <button className="btn small ghost" onClick={del} disabled={busy} title="Remove" aria-label="Remove">
          <Icon name="trash" />
        </button>
      </div>
    </div>
  );
}

function Preview({ item }: { item: Item }) {
  const [more, setMore] = useState(false);
  const c = item.content ?? {};
  if (item.kind === 'x_thread')
    return (
      <ol className="vr-thread">
        {(c.tweets ?? []).map((t: string, i: number) => (
          <li key={i}>
            <span>{t}</span>
            <small className={t.length > 280 ? 'vs-error-text' : 'muted'}>{t.length}/280</small>
          </li>
        ))}
      </ol>
    );
  return (
    <>
      <div className={`vr-text${more ? ' open' : ''}`}>{item.text}</div>
      {item.text.length > 360 && (
        <button className="btn small ghost vs-more" onClick={() => setMore(!more)}>
          {more ? 'Show less' : 'Show full text'}
        </button>
      )}
    </>
  );
}

function Apply({ item, data, onDone }: { item: Item; data: RecycleData; onDone: () => void }) {
  const t: Targets = data.targets ?? { funnels: [], groups: [], courses: [], channels: [] };
  const platforms = PLATFORMS[item.kind];
  const channels = platforms ? t.channels.filter((c) => platforms.includes(c.identifier)) : [];
  const [funnel, setFunnel] = useState(t.funnels[0]?.id ?? '');
  const [embed, setEmbed] = useState('auto');
  const [sel, setSel] = useState<string[]>(() => channels.map((c) => c.id));
  const [group, setGroup] = useState(t.groups[0]?.id ?? '');
  const [course, setCourse] = useState(t.courses[0]?.id ?? '');
  const lessons = t.courses.find((c) => c.id === course)?.lessons ?? [];
  const [lesson, setLesson] = useState('');
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const go = async (body: Record<string, unknown>, ask?: string) => {
    if (ask && !confirmAsk(ask)) return;
    setBusy(true);
    const r = await act(() => api.post<Item>(`/api/video-studio/recycle/${item.id}/apply`, body));
    setBusy(false);
    if (r) {
      toast(r.applied_label ?? "Adopted");
      setMore(false);
      onDone();
    }
  };
  const again = item.status === 'applied';
  const btn = (text: string, onClick: () => void, disabled = false) => (
    <button className={`btn small${again ? ' secondary' : ''}`} disabled={busy || disabled} onClick={onClick}>
      <Icon name="ok" /> {again ? `${text} (again)` : text}
    </button>
  );
  let body: React.ReactNode = null;
  switch (item.kind) {
    case 'blog':
      body = t.funnels.length ? (
        <div className="vs-inline">
          <Select value={funnel} onChange={setFunnel} options={t.funnels.map((f) => [f.id, f.name] as [string, string])} />
          <Select value={embed} onChange={setEmbed} options={[['auto', data.youtube ? 'Embed YouTube video' : 'Embed best clip'], ...(data.youtube ? [['clip', 'Embed best clip'] as [string, string]] : []), ['none', 'No video']]} />
          {btn('Create blog draft', () => go({ funnel_id: funnel, embed }), !funnel)}
        </div>
      ) : (
        <p className="muted small">No website with a blog yet. Create one under Websites & Funnels.</p>
      );
      break;
    case 'newsletter':
      body = <div className="vs-inline">{btn('Create campaign draft', () => go({}))}</div>;
      break;
    case 'linkedin':
    case 'x_thread':
    case 'instagram':
    case 'facebook':
      body = channels.length ? (
        <div className="vr-channels">
          <div className="social-pick">
            {channels.map((c) => {
              const on = sel.includes(c.id);
              return (
                <button key={c.id} type="button" className={`social-chip pick${on ? ' on' : ''}`} onClick={() => setSel(on ? sel.filter((x) => x !== c.id) : [...sel, c.id])}>
                  <ChannelAvatar c={c} size={22} /> {c.name}
                </button>
              );
            })}
          </div>
          {item.kind === 'instagram' && !data.public_base && <p className="muted small">Instagram will receive the best clip as a Reel. HyperLevel must be publicly accessible over HTTPS.</p>}
          {btn('Save as draft in Social Planner', () => go({ integration_ids: sel }), !sel.length || (item.kind === 'instagram' && !data.public_base))}
        </div>
      ) : (
        <p className="muted small">No matching channel ({platforms?.join(', ')}) is connected to this sub-account's Social Planner. Copy the text or connect a channel there.</p>
      );
      break;
    case 'youtube':
      body = <div className="vs-inline">{btn('Apply to YouTube Studio', () => go({}))}</div>;
      break;
    case 'shownotes':
      body = <div className="vs-inline">{btn('Save as project document', () => go({}), !data.public_base)}</div>;
      break;
    case 'community':
      body = t.groups.length ? (
        <div className="vs-inline">
          <Select value={group} onChange={setGroup} options={t.groups.map((g) => [g.id, g.name] as [string, string])} />
          {btn('Post to community', () => go({ group_id: group }, 'This post will appear immediately to group members. Post now?'), !group)}
        </div>
      ) : (
        <p className="muted small">No community groups yet.</p>
      );
      break;
    case 'lesson':
      body = t.courses.length ? (
        <div className="vs-inline">
          <Select value={course} onChange={(v) => (setCourse(v), setLesson(''))} options={t.courses.map((c) => [c.id, c.title] as [string, string])} />
          <Select value={lesson} onChange={setLesson} placeholder="Choose a lesson" options={lessons.map((l) => [l.id, l.title] as [string, string])} />
          {btn('Add clip to lesson', () => go({ course_id: course, lesson_id: lesson }), !lesson)}
        </div>
      ) : (
        <p className="muted small">No course lessons yet.</p>
      );
      break;
  }
  return (
    <div className="vr-apply">
      {again && (
        <p className="vr-done">
          <Icon name="ok" /> {item.applied_label} · {ago(item.applied_at)}
          {item.applied_url && <Link to={item.applied_url}>Open</Link>}
          {!more && (
            <button type="button" className="btn small ghost vr-again" onClick={() => setMore(true)}>
              Apply again
            </button>
          )}
        </p>
      )}
      {(!again || more) && body}
    </div>
  );
}

// --- editing -------------------------------------------------------------------------------------------

const lines = (v: unknown) => (Array.isArray(v) ? v.join('\n') : '');
const chapterLines = (v: unknown) => (Array.isArray(v) ? v.map((c: any) => `${c.time} ${c.title}`).join('\n') : '');
const toLines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
const toChapters = (s: string) =>
  toLines(s)
    .map((l) => l.match(/^((?:\d{1,2}:)?\d{1,2}:\d{2})\s+(.+)$/))
    .filter(Boolean)
    .map((m) => ({ time: m![1], title: m![2] }));

function EditItem({ item, onClose, onSaved }: { item: Item; onClose: () => void; onSaved: () => void }) {
  const [c, setC] = useState<any>(() => ({ ...item.content }));
  const set = (patch: any) => setC((x: any) => ({ ...x, ...patch }));
  const text = (key: string, label: string, rows = 0, hint?: string) => (
    <Field label={label} hint={hint ?? (rows ? `${String(c[key] ?? '').length} characters` : undefined)}>
      {rows ? <Textarea value={c[key]} onChange={(v) => set({ [key]: v })} rows={rows} /> : <Input value={c[key]} onChange={(v) => set({ [key]: v })} />}
    </Field>
  );
  const listField = (key: string, label: string, rows = 4, hint = 'One item per line') => (
    <Field label={label} hint={hint}>
      <Textarea value={c[`_${key}`] ?? lines(c[key])} onChange={(v) => set({ [`_${key}`]: v, [key]: toLines(v) })} rows={rows} />
    </Field>
  );
  const chapters = (label = "Chapters") => (
    <Field label={label} hint={'Use “00:00 Title” on each line. The first chapter starts at 00:00.'}>
      <Textarea value={c._chapters ?? chapterLines(c.chapters)} onChange={(v) => set({ _chapters: v, chapters: toChapters(v) })} rows={6} />
    </Field>
  );
  const tags = (key = 'hashtags', label = 'Hashtags') => (
    <Field label={label} hint="Separate with spaces">
      <Input value={c[`_${key}`] ?? (c[key] ?? []).join(' ')} onChange={(v) => set({ [`_${key}`]: v, [key]: v.split(/[\s,]+/).filter(Boolean) })} />
    </Field>
  );
  let form: React.ReactNode = null;
  switch (item.kind) {
    case 'blog':
      form = (
        <>
          {text('title', "Title")}
          {text('excerpt', 'Excerpt', 2)}
          {text('markdown', 'Text (Markdown, use ## for headings)', 16)}
          <div className="grid2">
            {text('seo_title', "SEO title", 0, `${String(c.seo_title ?? '').length}/60`)}
            {tags('tags', 'Tags')}
          </div>
          {text('seo_description', 'Meta description', 2, `${String(c.seo_description ?? '').length}/155`)}
        </>
      );
      break;
    case 'newsletter':
      form = (
        <>
          <div className="grid2">
            {text('subject', "Subject", 0, `${String(c.subject ?? '').length}/60`)}
            {text('preheader', "Preview text")}
          </div>
          {text('headline', "Heading")}
          {text('intro', 'Introduction (after “Hi [first name],”)', 4)}
          <h3>Key takeaways</h3>
          {(c.takeaways ?? []).map((t: any, i: number) => (
            <div className="vr-takeaway" key={i}>
              <Input value={t.title} onChange={(v) => set({ takeaways: c.takeaways.map((x: any, j: number) => (j === i ? { ...x, title: v } : x)) })} placeholder={`Item ${i + 1}`} />
              <Textarea value={t.text} onChange={(v) => set({ takeaways: c.takeaways.map((x: any, j: number) => (j === i ? { ...x, text: v } : x)) })} rows={2} />
            </div>
          ))}
          <div className="grid2">
            {text('cta_label', "Button text")}
            {text('cta_url', 'Button link (leave blank to link to video)')}
          </div>
        </>
      );
      break;
    case 'linkedin':
    case 'facebook':
      form = text('text', 'Text', 14, `${String(c.text ?? '').length} / ${item.kind === 'linkedin' ? 3000 : 5000} characters`);
      break;
    case 'x_thread':
      form = (
        <>
          {(c.tweets ?? []).map((t: string, i: number) => (
            <Field key={i} label={`Post ${i + 1}`} hint={<span className={t.length > 280 ? 'vs-error-text' : undefined}>{t.length}/280</span>}>
              <div className="vr-tweet">
                <Textarea value={t} onChange={(v) => set({ tweets: c.tweets.map((x: string, j: number) => (j === i ? v : x)) })} rows={3} />
                <button type="button" className="btn small ghost" aria-label="Remove post" onClick={() => set({ tweets: c.tweets.filter((_: string, j: number) => j !== i) })}>
                  <Icon name="trash" />
                </button>
              </div>
            </Field>
          ))}
          <button type="button" className="btn small secondary" onClick={() => set({ tweets: [...(c.tweets ?? []), ''] })}>
            + Post
          </button>
        </>
      );
      break;
    case 'instagram':
      form = (
        <>
          {text('caption', 'Caption', 10, `${String(c.caption ?? '').length} / 2200 characters including hashtags`)}
          {tags()}
        </>
      );
      break;
    case 'youtube':
      form = (
        <>
          {listField('titles', 'Title ideas', 10)}
          {text('intro', 'Description introduction', 4)}
          {chapters()}
          {tags()}
        </>
      );
      break;
    case 'shownotes':
      form = (
        <>
          {text('title', "Title")}
          {text('summary', "Summary", 5)}
          {chapters()}
          {listField('key_points', 'Key points')}
          {listField('quotes', 'Quotes', 3)}
        </>
      );
      break;
    case 'community':
      form = (
        <>
          {text('title', "Title")}
          {text('body', 'Text (Markdown)', 12)}
        </>
      );
      break;
    case 'lesson':
      form = (
        <>
          {text('title', "Heading")}
          {text('teaser', 'Teaser', 4)}
        </>
      );
      break;
  }
  const save = async () => {
    const content = Object.fromEntries(Object.entries(c).filter(([k]) => !k.startsWith('_')));
    if (await act(() => api.patch(`/api/video-studio/recycle/${item.id}`, { content }), "Saved")) onSaved();
  };
  return (
    <Modal
      title={`Edit ${item.label}`}
      wide
      onClose={onClose}
      footer={
        <button className="btn" onClick={save}>
          Save
        </button>
      }
    >
      <div className="vr-edit">{form}</div>
    </Modal>
  );
}

// --- clip thumbnails (for newsletter images) ---------------------------------------------------------

const queue: (() => Promise<void>)[] = [];
const tried = new Set<string>();
let pumping = false;
const once = <T,>(el: HTMLVideoElement, ok: string, ms = 15000) =>
  new Promise<T | void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    el.addEventListener(ok, () => (clearTimeout(t), resolve()), { once: true });
    el.addEventListener('error', () => (clearTimeout(t), reject(new Error('video'))), { once: true });
  });

/** Grabs a frame of a clip in the browser (one clip at a time) and stores it as its thumbnail. */
export function captureThumb(clipId: string, src: string, onDone?: () => void) {
  if (tried.has(clipId) || typeof document === 'undefined') return;
  tried.add(clipId);
  queue.push(async () => {
    const v = document.createElement('video');
    v.muted = true;
    v.preload = 'auto';
    v.playsInline = true;
    v.src = src;
    try {
      await once(v, 'loadedmetadata');
      v.currentTime = Math.min(1.5, (Number.isFinite(v.duration) ? v.duration : 3) / 3);
      await once(v, 'seeked');
      if (!v.videoWidth) return;
      const w = 360;
      const h = Math.min(800, Math.round((w * v.videoHeight) / v.videoWidth));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d')!.drawImage(v, 0, 0, w, h);
      await api.post(`/api/video-studio/clips/${clipId}/thumb`, { data: canvas.toDataURL('image/jpeg', 0.82) });
      onDone?.();
    } finally {
      v.removeAttribute('src');
      v.load();
    }
  });
  void pump();
}
async function pump() {
  if (pumping) return;
  pumping = true;
  while (queue.length) {
    try {
      await queue.shift()!();
    } catch {
      /* no frame – the newsletter then links the clip as text */
    }
  }
  pumping = false;
}

// --- Autopilot ----------------------------------------------------------------------------------------

export function Autopilot({ publicBase, layouts, subtitles }: { publicBase: boolean; layouts: [string, string][]; subtitles: [string, string][] }) {
  const ap = useLoad(() => api.get<any>('/api/video-studio/autopilot'), []);
  const social = useLoad(() => api.get<any>('/api/social').catch(() => ({ configured: false, channels: [] })), []);
  const funnels = useLoad(() => api.get<any[]>('/api/funnels').catch(() => []), []);
  const [s, setS] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (ap.data && !s) setS(ap.data.settings);
  }, [ap.data]);
  usePoll(!!s?.enabled, ap.reload, 30_000);
  if (ap.error) return <Empty>{ap.error}</Empty>;
  if (!ap.data || !s) return <Spinner />;
  const set = (patch: any) => setS((x: any) => ({ ...x, ...patch }));
  const state = ap.data.state ?? {};
  const kinds: Kind[] = ap.data.kinds ?? [];
  const channels: any[] = (social.data?.channels ?? []).filter((c: any) => !c.disabled);
  const websites = (funnels.data ?? []).filter((f: any) => f.kind === 'website');
  const save = async (patch: any = {}) => {
    setBusy(true);
    const r = await act(() => api.put<any>('/api/video-studio/autopilot', { ...s, ...patch }), "Saved");
    setBusy(false);
    if (r) {
      setS(r.settings);
      ap.reload();
    }
  };
  const check = async () => {
    setBusy(true);
    const r = await act(() => api.post('/api/video-studio/autopilot/check'), 'Sources checked');
    setBusy(false);
    if (r) ap.reload();
  };
  const setMode = (mode: string) => {
    if (mode === 'auto' && !confirmAsk('Schedule automatically? Clips and social posts will be published at the selected times without approval. Blog posts and newsletters remain drafts. Turn on automatic scheduling?')) return;
    set({ mode });
  };
  const feeds: any[] = s.feeds ?? [];
  const setFeed = (i: number, patch: any) => set({ feeds: feeds.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  const toggle = (key: string, v: string, on: boolean) => set({ [key]: on ? [...(s[key] ?? []), v] : (s[key] ?? []).filter((x: string) => x !== v) });
  return (
    <div className="vs-layout vr-ap">
      <div className="card vr-ap-form" data-tour="vs-autopilot">
        <div className="vs-head-row">
          <h2>
            <Icon name="rss" /> Autopilot
          </h2>
          <Check checked={s.enabled} onChange={(v) => set({ enabled: v })} label={<strong>{s.enabled ? "Active" : "Off"}</strong>} />
        </div>
        <p className="muted small">New videos from a YouTube channel or podcast are automatically turned into Shorts. The best clips and recycled content are added to Social Planner across the coming days.</p>
        {ap.data.ai && <AiHint text={ap.data.ai} />}

        <h3>Sources</h3>
        {feeds.map((f, i) => (
          <div className="vr-feed" key={f.id ?? i}>
            <Select value={f.type} onChange={(v) => setFeed(i, { type: v })} options={[['youtube', 'YouTube channel'], ['podcast', 'Podcast (RSS)']]} />
            <Input value={f.url} onChange={(v) => setFeed(i, { url: v })} placeholder={f.type === 'podcast' ? 'https://…/feed.xml' : 'Channel ID UC… or https://www.youtube.com/channel/UC…'} />
            <Input value={f.label} onChange={(v) => setFeed(i, { label: v })} placeholder="Name" />
            <button type="button" className="btn small ghost" aria-label="Remove source" onClick={() => set({ feeds: feeds.filter((_, j) => j !== i) })}>
              <Icon name="trash" />
            </button>
          </div>
        ))}
        {feeds.length < 5 && (
          <button type="button" className="btn small secondary vr-add" onClick={() => set({ feeds: [...feeds, { type: 'youtube', url: '', label: '' }] })}>
            + Add source
          </button>
        )}
        <p className="muted small">
          YouTube: find the channel ID under “Share → Copy channel ID” (handles starting with @ are not supported). Podcasts need video episodes or a YouTube link; audio-only episodes are skipped. On the first check, the Autopilot records existing videos and processes only new ones.
        </p>

        <h3>Approval</h3>
        <div className="vr-modes">
          <label className={`vr-mode${s.mode !== 'auto' ? ' on' : ''}`}>
            <input type="radio" name="ap-mode" checked={s.mode !== 'auto'} onChange={() => setMode('approve')} />
            <span>
              <span className="vr-mode-title">
                <strong>Drafts for approval</strong> <Badge tone="green">Recommended</Badge>
              </span>
              <small className="muted">Everything is saved as a draft in Social Planner. Approve the posts in Postiz.</small>
            </span>
          </label>
          <label className={`vr-mode${s.mode === 'auto' ? ' on' : ''}`}>
            <input type="radio" name="ap-mode" checked={s.mode === 'auto'} onChange={() => setMode('auto')} />
            <span>
              <strong>Schedule automatically</strong>
              <small className="muted">Clips and social posts are published at the selected times without approval.</small>
            </span>
          </label>
        </div>

        <h3>Clips</h3>
        <div className="grid2">
          <Field label="Best clips per video">
            <Select value={String(s.top_n)} onChange={(v) => set({ top_n: Number(v) })} options={Array.from({ length: 11 }, (_, i) => [String(i), i === 0 ? 'None' : String(i)] as [string, string])} />
          </Field>
          <Field label="Maximum videos per day">
            <Select value={String(s.max_per_day)} onChange={(v) => set({ max_per_day: Number(v) })} options={['1', '2', '3', '5', '10']} />
          </Field>
          <Field label="Clips per job (OpenShorts)">
            <Select value={String(s.options?.clips ?? '')} onChange={(v) => set({ options: { ...s.options, clips: v ? Number(v) : undefined } })} options={[['', 'Let AI decide'], ...Array.from({ length: 10 }, (_, i) => [String(i + 1), String(i + 1)] as [string, string])]} />
          </Field>
          <Field label="Captions">
            <Select value={s.options?.subtitles ?? 'default'} onChange={(v) => set({ options: { ...s.options, subtitles: v } })} options={subtitles} />
          </Field>
          <Field label="Layout">
            <Select value={s.options?.layout ?? 'auto'} onChange={(v) => set({ options: { ...s.options, layout: v } })} options={layouts} />
          </Field>
          <Field label="Times" hint="e.g. 10:00, 17:30 – one post per time">
            <Input value={s._times ?? (s.times ?? []).join(', ')} onChange={(v) => set({ _times: v, times: v.split(/[\s,;]+/).filter(Boolean) })} />
          </Field>
        </div>
        <Field label="Weekdays">
          <div className="vr-days">
            {DAYS.map(([k, l]) => {
              const on = (s.days ?? []).includes(k);
              return (
                <button key={k} type="button" className={`social-chip pick${on ? ' on' : ''}`} onClick={() => toggle('days', k, !on)}>
                  {l}
                </button>
              );
            })}
          </div>
        </Field>
        <Field label="Channels" hint="Clips go to channels that support video (YouTube Shorts, TikTok, Instagram, etc.); text goes to the matching platform.">
          {channels.length ? (
            <div className="social-pick">
              {channels.map((c) => {
                const on = (s.integration_ids ?? []).includes(c.id);
                return (
                  <button key={c.id} type="button" className={`social-chip pick${on ? ' on' : ''}`} onClick={() => toggle('integration_ids', c.id, !on)} title={c.label}>
                    <ChannelAvatar c={c} size={22} /> {c.name} <span className="muted small">{c.label}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="muted small">{social.data?.configured ? 'No channels in Social Planner yet.' : 'Social Planner is not connected. Clips will stay in Video Studio.'}</p>
          )}
        </Field>
        {!publicBase && <p className="vs-warn">Postiz retrieves clips from HyperLevel, so HyperLevel must be publicly accessible over HTTPS.</p>}

        <h3>Recycling</h3>
        <div className="vr-kinds">
          {kinds.map((k) => {
            const on = (s.recycle ?? []).includes(k.key);
            return (
              <label key={k.key} className={`vr-kind${k.available ? '' : ' off'}${on ? ' on' : ''}`} title={k.reason || undefined}>
                <input type="checkbox" disabled={!k.available} checked={on} onChange={(e) => toggle('recycle', k.key, e.target.checked)} />
                <Icon name={ICON[k.key] ?? 'sparkles'} />
                <span>{k.label}</span>
              </label>
            );
          })}
        </div>
        <Field label="Blog drafts in" hint="Newsletters and social posts are always saved as drafts. YouTube, show notes, community posts, and lessons wait in the job's Recycling tab.">
          <Select value={s.funnel_id ?? ''} onChange={(v) => set({ funnel_id: v || null })} placeholder="– Don't apply blog drafts –" options={websites.map((f: any) => [f.id, f.name] as [string, string])} />
        </Field>

        <h3>Notify</h3>
        <div className="vs-inline">
          <Check checked={s.notify_push} onChange={(v) => set({ notify_push: v })} label="Send push notifications to the team" />
          <Check checked={s.notify_email} onChange={(v) => set({ notify_email: v })} label="Email the company address" />
        </div>
        <div className="vs-inline vr-ap-actions">
          <button className="btn" disabled={busy} onClick={() => save()}>
            Save
          </button>
          <button className="btn secondary" disabled={busy || !ap.data.settings.enabled} onClick={check}>
            <Icon name="refresh" /> Check now
          </button>
        </div>
      </div>
      <div className="card vr-ap-state">
        <h2>Status</h2>
        <p className="muted small">{state.last_run ? `Last checked ${ago(state.last_run)} · every 10 minutes` : 'Not checked yet.'}</p>
        {(ap.data.settings.feeds ?? []).map((f: any) => {
          const fs = state.feeds?.[f.id] ?? {};
          return (
            <div className="vr-feed-state" key={f.id}>
              <Icon name={f.type === 'podcast' ? 'mic' : 'play'} />
              <span>
                <strong>{f.label}</strong>
                <span className="muted small">
                  {fs.last_checked ? `checked ${ago(fs.last_checked)}` : "not checked yet"}
                  {fs.last_item ? ` · latest: “${fs.last_item}”` : ''}
                </span>
                {fs.last_error && <span className="small vs-error-text">{fs.last_error}</span>}
              </span>
            </div>
          );
        })}
        <h3>Log</h3>
        {state.log?.length ? (
          <ul className="vr-log">
            {state.log.map((l: any, i: number) => (
              <li key={i}>
                <span className="muted small">{ago(l.at)}</span> {l.text}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">The Autopilot log shows new videos, scheduled clips, and notices.</p>
        )}
      </div>
    </div>
  );
}

// --- workflow step ---------------------------------------------------------------------------------------

export function RecycleStep({ step, set }: { step: any; set: (patch: any) => void }) {
  const kinds: string[] = step.kinds ?? [];
  return (
    <>
      <Field label="Job" hint={'After the “Shorts ready” trigger, use {{event.jobId}}.'}>
        <Input value={step.job_id ?? '{{event.jobId}}'} onChange={(v) => set({ job_id: v })} />
      </Field>
      <Field label="… or video URL (template variables allowed)" hint="Without a completed job: create Shorts first, then recycle the content.">
        <Input value={step.url} onChange={(v) => set({ url: v })} placeholder="{{contact.custom.video_url}}" />
      </Field>
      <Field label="Content" hint="If nothing is selected, all content available to this sub-account is used.">
        <div className="vr-kinds">
          {RECYCLE_KINDS.map(([k, l, icon]) => (
            <label key={k} className={`vr-kind${kinds.includes(k) ? ' on' : ''}`}>
              <input type="checkbox" checked={kinds.includes(k)} onChange={(e) => set({ kinds: e.target.checked ? [...kinds, k] : kinds.filter((x) => x !== k) })} />
              <Icon name={icon} />
              <span>{l}</span>
            </label>
          ))}
        </div>
      </Field>
      <p className="muted small">The AI assistant generates the content (counts toward your AI limit). Items wait for approval in the Video Studio's Recycling tab. Nothing is published automatically.</p>
      <MergeHint />
    </>
  );
}
