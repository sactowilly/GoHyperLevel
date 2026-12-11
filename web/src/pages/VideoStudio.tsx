import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, ago, api, currentLocation } from '../api';
import { Icon, type IconName } from '../icons';
import { useSession } from '../session';
import { Badge, Check, Copy, Empty, Field, Input, Link, MergeHint, Modal, PageHead, Select, Spinner, Tabs, Textarea, act, confirmAsk, navigate, toast, toastError, useLoad } from '../ui';
import { ChannelAvatar } from './Social';
import { Autopilot, Recycling, captureThumb } from './VideoRecycle';
import { SignupLink } from '../referrals';

/**
 * Video studio (Marketing): long video → AI-selected 9:16 shorts via OpenShorts → review → Social
 * Planner. Also the agency card (Agency → Integrations → Setup) and the workflow step.
 * Content-Recycling and the Autopilot live in VideoRecycle.tsx.
 */

type Tone = 'gray' | 'green' | 'red' | 'blue' | 'yellow' | 'purple';
const ACTIVE = ['uploading', 'submitting', 'queued', 'processing', 'finishing'];
const STATUS_TONE: Record<string, Tone> = { uploading: 'blue', submitting: 'blue', confirm: 'yellow', queued: 'gray', processing: 'blue', finishing: 'purple', completed: 'green', failed: 'red' };
// Same keys as the server (services/openshorts.ts); labels for the workflow step, which loads nothing.
const LAYOUTS: [string, string][] = [
  ['auto', 'Automatic (AI selects)'],
  ['track', 'Track face'],
  ['general', 'Full frame (blurred edges)'],
  ['split', 'Two speakers stacked'],
  ['screencast', 'Screen + speaker'],
];
const SUBTITLES: [string, string][] = [
  ['default', "Default"],
  ['hormozi', 'Word by word'],
  ['pill', 'Lila Box'],
  ['lime', 'Green box'],
  ['oneword', 'One large word'],
  ['clean', "Subtle"],
  ['off', "None"],
];
const FRAMINGS: [string, string][] = [
  ['full', 'Full frame (blurred background)'],
  ['track', 'Track person (crop)'],
  ['auto', "Automatic"],
];

interface Studio {
  configured: boolean;
  mode: 'hosted' | 'selfhosted' | null;
  features: Record<string, boolean>;
  youtube_urls: boolean;
  retention_hours: number | null;
  dubbing: boolean;
  ai_shorts: boolean;
  languages: Record<string, string>;
  layouts: Record<string, string>;
  subtitle_styles: Record<string, string>;
  hook_styles: Record<string, string>;
  formats: Record<string, string>;
  max_upload_mb: number;
  chunk_size: number;
  public_base: boolean;
  social: boolean;
  error: string | null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const localInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const mediaSrc = (url: string, extra = '') => `${url}?locationId=${encodeURIComponent(currentLocation())}${extra}`;
const scoreTone = (s: number | null) => (s === null ? 'none' : s >= 80 ? 'hot' : s >= 60 ? 'good' : 'low');
const hours = (h: number) => (h >= 48 && h % 24 === 0 ? `${h / 24} days` : `${h} h`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Re-load while something runs on the OpenShorts side. */
function usePoll(active: boolean, reload: () => unknown, ms = 4000) {
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => void reload(), ms);
    return () => clearInterval(t);
  }, [active, reload, ms]);
}

/** One part of a chunked upload (XHR for the progress bar). */
function putChunk(uploadId: string, offset: number, part: Blob, onLoaded: (n: number) => void): Promise<{ received: number }> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('PUT', `/api/video-studio/uploads/${uploadId}?offset=${offset}`);
    x.setRequestHeader('x-pghl', '1');
    x.setRequestHeader('x-location-id', currentLocation());
    x.setRequestHeader('content-type', 'application/octet-stream');
    x.upload.onprogress = (e) => onLoaded(e.loaded);
    x.onload = () => {
      let data: any = null;
      try {
        data = JSON.parse(x.responseText);
      } catch {
        /* not JSON */
      }
      if (x.status >= 200 && x.status < 300) resolve(data);
      else reject(new ApiError(x.status, data?.error ?? `Error ${x.status}`));
    };
    x.onerror = () => reject(new ApiError(0, 'Connection interrupted'));
    x.send(part);
  });
}

/** Uploads a video in parts (resumes a part up to 3 times) and returns the upload id. */
export async function uploadVideo(file: File, onProgress: (share: number) => void): Promise<string> {
  const start = await api.post<{ id: string; chunk_size: number }>('/api/video-studio/uploads', { name: file.name, size: file.size, type: file.type });
  let offset = 0;
  while (offset < file.size) {
    const part = file.slice(offset, offset + start.chunk_size);
    for (let tries = 1; ; tries++) {
      try {
        const base = offset;
        const r = await putChunk(start.id, offset, part, (n) => onProgress(Math.min(1, (base + n) / file.size)));
        offset = r.received;
        break;
      } catch (e) {
        const status = (e as ApiError).status;
        if (tries >= 3 || (status >= 400 && status < 500 && status !== 409)) throw e;
        await sleep(1500 * tries);
      }
    }
  }
  onProgress(1);
  return start.id;
}

function DropZone({ file, onFile, maxMb }: { file: File | null; onFile: (f: File | null) => void; maxMb: number }) {
  const [over, setOver] = useState(false);
  const take = (f?: File | null) => {
    if (!f) return;
    if (f.size > maxMb * 1024 * 1024) return toastError(`File larger than ${maxMb} MB`);
    onFile(f);
  };
  return (
    <label
      className={`vs-drop${over ? ' over' : ''}${file ? ' has' : ''}`}
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files?.[0]);
      }}
    >
      <input type="file" accept="video/*,.mkv,.mov,.m4v" onChange={(e) => take(e.target.files?.[0])} />
      <Icon name="upload" size={20} />
      {file ? (
        <span>
          <strong>{file.name}</strong> <span className="muted small">{(file.size / 1024 / 1024).toFixed(1)} MB</span>
        </span>
      ) : (
        <span>
          Drop a video here or <u>choose a file</u>
          <br />
          <span className="muted small">MP4, MOV, WebM, MKV — up to {maxMb >= 1024 ? `${(maxMb / 1024).toFixed(maxMb % 1024 ? 1 : 0)} GB` : `${maxMb} MB`}</span>
        </span>
      )}
    </label>
  );
}

function Progress({ value, label }: { value: number; label?: ReactNode }) {
  return (
    <div className="vs-progress">
      <div className="bar">
        <div style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
      </div>
      {label && <span className="muted small">{label}</span>}
    </div>
  );
}

// --- page --------------------------------------------------------------------------------------

export function VideoStudio({ path = [] }: { path?: string[] }) {
  const session = useSession();
  const st = useLoad(() => api.get<Studio>('/api/video-studio'), []);
  if (st.error) return <Empty>{st.error}</Empty>;
  if (!st.data) return <Spinner />;
  const s = st.data;
  const head = <PageHead title="Video studio" sub="Turn long videos into AI-selected shorts with captions. Review, edit, and schedule them in Social Planner." />;
  if (!s.configured)
    return (
      <>
        {head}
        <div className="card vs-setup-hint">
          <Icon name="studio" size={28} />
          <h2>Not connected yet</h2>
          <p className="muted">Video studio processes videos through OpenShorts, either self-hosted alongside HyperLevel or through openshorts.app.</p>
          {session.user.role === 'admin' ? (
            <button className="btn" onClick={() => navigate('agency/integrations/setup')}>
              Connect OpenShorts
            </button>
          ) : (
            <p className="muted small">The agency configures this under Integrations.</p>
          )}
        </div>
      </>
    );
  const [sub] = path;
  const tab = sub === 'youtube' || sub === 'ugc' || sub === 'autopilot' ? sub : 'jobs';
  const jobId = sub && tab === 'jobs' ? sub : undefined;
  // YouTube-Studio also shows the descriptions taken over from Content-Recycling.
  const tabs: [string, string][] = [['jobs', 'Video shorts'], ['autopilot', 'Autopilot'], ['youtube', 'YouTube studio']];
  if (s.features.ai_shorts) tabs.push(['ugc', 'AI Shorts']);
  return (
    <>
      {head}
      {s.error && <p className="vs-warn">OpenShorts reported: {s.error}</p>}
      {jobId ? (
        <JobDetail id={jobId} studio={s} />
      ) : (
        <>
          {tabs.length > 1 && <Tabs tabs={tabs} value={tab} onChange={(v) => navigate(v === 'jobs' ? 'video-studio' : `video-studio/${v}`)} />}
          {tab === 'jobs' && <Jobs studio={s} />}
          {tab === 'youtube' && <YoutubeStudio studio={s} />}
          {tab === 'ugc' && <UgcStudio studio={s} />}
          {tab === 'autopilot' && <Autopilot publicBase={s.public_base} layouts={LAYOUTS} subtitles={SUBTITLES} />}
        </>
      )}
    </>
  );
}

// --- jobs ----------------------------------------------------------------------------------------

function Jobs({ studio }: { studio: Studio }) {
  const jobs = useLoad(() => api.get<any[]>('/api/video-studio/jobs'), []);
  const active = !!jobs.data?.some((j) => ACTIVE.includes(j.status));
  usePoll(active, jobs.reload);
  return (
    <div className="vs-layout">
      <NewJob studio={studio} onCreated={jobs.reload} />
      <div className="card vs-jobs" data-tour="vs-jobs">
        <div className="vs-jobs-head">
          <h2>Jobs</h2>
          {active && <span className="muted small">Updates automatically</span>}
        </div>
        {!jobs.data ? (
          <Spinner />
        ) : jobs.data.length ? (
          jobs.data.map((j) => <JobRow key={j.id} j={j} />)
        ) : (
          <Empty>No shorts yet. Paste a link or upload a video, and OpenShorts will find the best moments.</Empty>
        )}
      </div>
    </div>
  );
}

function JobRow({ j }: { j: any }) {
  const icon: IconName = j.source_type === 'upload' ? 'upload' : j.source_type === 'ugc' ? 'sparkles' : 'link';
  const running = ACTIVE.includes(j.status);
  return (
    <button type="button" className="vs-job" onClick={() => navigate(`video-studio/${j.id}`)}>
      <span className="vs-job-icon">
        <Icon name={icon} />
      </span>
      <span className="vs-job-main">
        <strong>{j.title}</strong>
        <span className="muted small">
          {ago(j.created_at)}
          {j.origin && j.origin !== 'manuell' ? ` · via ${j.origin === 'KI-Shorts' ? 'AI Shorts' : j.origin}` : ''}
          {j.clips_count ? ` · ${j.clips_count} ${j.clips_count === 1 ? 'Clip' : 'Clips'}` : ''}
          {j.best_score !== null && j.best_score !== undefined ? ` · best score ${j.best_score}` : ''}
          {j.planned_count ? ` · ${j.planned_count} scheduled` : ''}
        </span>
        {running && <Progress value={j.progress} label={j.stage} />}
        {j.status === 'confirm' && <span className="small vs-warn-text">{j.stage}</span>}
        {j.status === 'failed' && j.error && <span className="small vs-error-text">{j.error}</span>}
      </span>
      <Badge tone={STATUS_TONE[j.status] ?? 'gray'}>{j.status_label}</Badge>
    </button>
  );
}

function NewJob({ studio, onCreated }: { studio: Studio; onCreated: () => void }) {
  const [mode, setMode] = useState<'url' | 'file'>('url');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [o, setO] = useState({ clips: '', length: '', layout: 'auto', subtitles: 'default', hook: true, hook_style: 'pill', dub_language: '', format: 'vertical' });
  const [more, setMore] = useState(false);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const set = (p: Partial<typeof o>) => setO({ ...o, ...p });
  const ready = rights && (mode === 'url' ? /^https?:\/\/\S+$/i.test(url.trim()) : !!file);
  const submit = async () => {
    setBusy(true);
    try {
      let upload_id: string | undefined;
      if (mode === 'file' && file) {
        setProgress(0);
        upload_id = await uploadVideo(file, setProgress);
      }
      const [min_seconds, max_seconds] = o.length ? o.length.split('-').map(Number) : [undefined, undefined];
      const { length: _len, ...rest } = o;
      await api.post('/api/video-studio/jobs', { url: mode === 'url' ? url.trim() : undefined, upload_id, title: title.trim() || undefined, options: { ...rest, min_seconds, max_seconds, clips: o.clips ? Number(o.clips) : undefined, dub_language: o.dub_language || undefined } });
      toast(mode === 'file' ? 'Uploaded — OpenShorts is processing' : 'Job started');
      setUrl('');
      setFile(null);
      setTitle('');
      onCreated();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };
  const ytBlocked = mode === 'url' && !studio.youtube_urls && /youtu\.?be/i.test(url);
  return (
    <div className="card vs-new" data-tour="vs-new">
      <h2>New shorts</h2>
      <div className="vs-seg" role="tablist">
        <button type="button" className={mode === 'url' ? 'on' : ''} onClick={() => setMode('url')}>
          <Icon name="link" /> Link
        </button>
        <button type="button" className={mode === 'file' ? 'on' : ''} onClick={() => setMode('file')}>
          <Icon name="upload" /> File
        </button>
      </div>
      {mode === 'url' ? (
        <Field label="Video link" hint={ytBlocked ? <span className="vs-error-text">This OpenShorts instance does not accept YouTube links. Upload the file instead.</span> : 'YouTube video or direct video file (MP4)'}>
          <Input value={url} onChange={setUrl} placeholder="https://www.youtube.com/watch?v=…" inputMode="url" />
        </Field>
      ) : (
        <DropZone file={file} onFile={setFile} maxMb={studio.max_upload_mb} />
      )}
      <Field label="Title (optional)">
        <Input value={title} onChange={setTitle} placeholder="z. B. Podcast Folge 12" />
      </Field>
      <div className="grid2">
        <Field label="Number of clips">
          <Select value={o.clips} onChange={(v) => set({ clips: v })} options={[['', 'KI entscheidet'], ...Array.from({ length: 10 }, (_, i) => [String(i + 1), String(i + 1)] as [string, string])]} />
        </Field>
        <Field label="Captions">
          <Select value={o.subtitles} onChange={(v) => set({ subtitles: v })} options={Object.entries(studio.subtitle_styles).map(([k, l]) => [k, l])} />
        </Field>
      </div>
      <button type="button" className="btn small ghost vs-more" onClick={() => setMore(!more)} aria-expanded={more}>
        {more ? '▾' : '▸'} More options
      </button>
      {more && (
        <div className="vs-more-box">
          <div className="grid2">
            <Field label="Layout">
              <Select value={o.layout} onChange={(v) => set({ layout: v })} options={Object.entries(studio.layouts).map(([k, l]) => [k, l])} />
            </Field>
            <Field label="Clip length">
              <Select value={o.length} onChange={(v) => set({ length: v })} options={[['', 'Standard (15–60 s)'], ['15-30', '15–30 s'], ['30-60', '30–60 s'], ['45-90', '45–90 s'], ['60-180', '1–3 Min.']]} />
            </Field>
          </div>
          <div className="grid2">
            <Field label="Format">
              <Select value={o.format} onChange={(v) => set({ format: v })} options={Object.entries(studio.formats).map(([k, l]) => [k, l])} />
            </Field>
            <Field label="Hook-Stil">
              <Select value={o.hook_style} onChange={(v) => set({ hook_style: v })} options={Object.entries(studio.hook_styles).map(([k, l]) => [k, l])} />
            </Field>
          </div>
          <Check checked={o.hook} onChange={(v) => set({ hook: v })} label="Show hook text in the first few seconds" />
          {studio.dubbing ? (
            <Field label="AI dubbing (ElevenLabs)" hint="OpenShorts detects the video's language, then dubs it into the selected language.">
              <Select value={o.dub_language} onChange={(v) => set({ dub_language: v })} options={[['', 'None — original audio'], ...Object.entries(studio.languages).map(([k, l]) => [k, l] as [string, string])]} />
            </Field>
          ) : (
            <p className="muted small">OpenShorts detects the language automatically. AI dubbing requires an ElevenLabs key (Agency → Integrations).</p>
          )}
        </div>
      )}
      <Check checked={rights} onChange={setRights} label="I have the rights to this video" tour="vs-rights" />
      {progress !== null && <Progress value={progress * 100} label={`Uploading … ${Math.round(progress * 100)} %`} />}
      <button className="btn vs-go" disabled={!ready || busy || ytBlocked} onClick={submit}>
        <Icon name="studio" /> {busy ? (progress !== null ? "Uploading …" : 'Starting …') : 'Create shorts'}
      </button>
      <p className="muted small vs-note">
        {studio.mode === 'hosted' ? 'Runs on openshorts.app (GPU; about 1 minute per 8 minutes of video).' : 'Runs on your server; expect 5–8 minutes per 8 minutes of video.'}
        {studio.retention_hours ? ` Clips remain in OpenShorts for ${hours(studio.retention_hours)} — schedule or download them in time.` : ''}
      </p>
    </div>
  );
}

// --- job detail + clip review -----------------------------------------------------------------------

function JobDetail({ id, studio }: { id: string; studio: Studio }) {
  const job = useLoad(() => api.get<any>(`/api/video-studio/jobs/${id}`), [id]);
  const j = job.data;
  const running = !!j && (ACTIVE.includes(j.status) || j.clips?.some((c: any) => c.pending));
  usePoll(running, job.reload);
  const [edit, setEdit] = useState<any>(null);
  const [plan, setPlan] = useState<any>(null);
  const focus = useMemo(() => new URLSearchParams(location.search).get('clip'), []);
  const [view, setView] = useState(() => (new URLSearchParams(location.search).get('tab') === 'recycling' ? 'recycling' : 'clips'));
  const switchView = (v: string) => {
    setView(v);
    history.replaceState(null, '', v === 'recycling' ? `${location.pathname}?tab=recycling` : location.pathname);
  };
  useEffect(() => {
    if (focus && j) document.getElementById(`clip-${focus}`)?.scrollIntoView({ block: 'center' });
  }, [focus, !!j]);
  if (job.error) return <Empty action={<Link to="video-studio">Back to all jobs</Link>}>{job.error}</Empty>;
  if (!j) return <Spinner />;
  const refresh = async () => {
    const r = await act(() => api.post(`/api/video-studio/jobs/${id}/refresh`));
    if (r) job.setData(r);
  };
  const remove = async () => {
    if (!confirmAsk('Remove this job and its clips from video studio? Scheduled posts will remain in Social Planner.')) return;
    if (await act(() => api.del(`/api/video-studio/jobs/${id}`), "Deleted")) navigate('video-studio');
  };
  const confirmLow = async () => {
    const r = await act(() => api.post(`/api/video-studio/jobs/${id}/confirm`), "Started");
    if (r) job.setData(r);
  };
  const opts = j.options ?? {};
  return (
    <>
      <div className="card vs-head">
        <Link to="video-studio" className="vs-back">
          ← All jobs
        </Link>
        <div className="vs-head-row">
          <div className="vs-head-main">
            <h2>{j.title}</h2>
            <div className="muted small">
              {j.source_type === 'url' && j.source_url ? (
                <a href={j.source_url} target="_blank" rel="noreferrer noopener">
                  Open source <Icon name="external" size={12} />
                </a>
              ) : j.source_type === 'ugc' ? (
                "AI short"
              ) : (
                j.source_name
              )}
              {' · '}
              {ago(j.created_at)}
              {j.kind === 'clips' && ` · ${LAYOUTS.find((l) => l[0] === opts.layout)?.[1] ?? "Automatic"} · Untertitel: ${SUBTITLES.find((l) => l[0] === opts.subtitles)?.[1] ?? "Default"}`}
              {opts.dub_language ? ` · vertont: ${opts.dub_language}` : ''}
            </div>
          </div>
          <Badge tone={STATUS_TONE[j.status] ?? 'gray'}>{j.status_label}</Badge>
        </div>
        {ACTIVE.includes(j.status) && <Progress value={j.progress} label={j.stage} />}
        {j.status === 'confirm' && (
          <p className="vs-warn">
            {j.stage}{' '}
            <button className="btn small" onClick={confirmLow}>
              Trotzdem verarbeiten
            </button>
          </p>
        )}
        {j.status === 'failed' && <p className="vs-error-text">{j.error}</p>}
        <div className="vs-head-actions">
          {['queued', 'processing'].includes(j.status) && (
            <button className="btn small secondary" onClick={refresh}>
              <Icon name="refresh" /> Status abrufen
            </button>
          )}
          <button className="btn small ghost" onClick={remove}>
            <Icon name="trash" /> Delete
          </button>
        </div>
      </div>
      {j.kind === 'clips' && j.status === 'completed' && <Tabs tabs={[['clips', `Clips (${j.clips?.length ?? 0})`], ['recycling', 'Recycling']]} value={view} onChange={switchView} />}
      {view === 'recycling' && j.kind === 'clips' && j.status === 'completed' ? (
        <Recycling job={j} />
      ) : j.clips?.length ? (
        <div className="vs-grid">
          {j.clips.map((c: any) => (
            <ClipCard key={c.id} c={c} focus={focus === c.id} studio={studio} onEdit={() => setEdit(c)} onPlan={() => setPlan(c)} onChange={job.reload} />
          ))}
        </div>
      ) : (
        <Empty>{running ? 'The first clips will appear here when OpenShorts finishes processing.' : j.status === 'failed' ? 'No clips.' : 'No clips yet.'}</Empty>
      )}
      {edit && <EditClip clip={edit} job={j} studio={studio} onClose={() => setEdit(null)} onSaved={() => (setEdit(null), job.reload())} />}
      {plan && <PlanClip clip={plan} studio={studio} onClose={() => setPlan(null)} onDone={() => (setPlan(null), job.reload())} />}
    </>
  );
}

function ClipCard({ c, focus, studio, onEdit, onPlan, onChange }: { c: any; focus: boolean; studio: Studio; onEdit: () => void; onPlan: () => void; onChange: () => void }) {
  const saveDoc = async () => {
    if (await act(() => api.post(`/api/video-studio/clips/${c.id}/doc`), 'Saved under Documents in the project')) onChange();
  };
  const remove = async () => {
    if (!confirmAsk(`Remove clip “${c.title}”?`)) return;
    if (await act(() => api.del(`/api/video-studio/clips/${c.id}`), "Removed")) onChange();
  };
  const busy = c.pending > 0;
  // A still frame for newsletters (captured once in the browser, stored by HyperLevel).
  useEffect(() => {
    if (!c.thumb_url && !busy) captureThumb(c.id, mediaSrc(c.video_url, `&v=${encodeURIComponent(c.updated_at)}`));
  }, [c.id, c.thumb_url, busy]);
  return (
    <div className={`card vs-clip${focus ? ' focus' : ''}`} id={`clip-${c.id}`}>
      <div className="vs-player">
        <video src={mediaSrc(c.video_url, `&v=${encodeURIComponent(c.updated_at)}`)} controls preload="metadata" playsInline />
        {c.score !== null && (
          <span className={`vs-score ${scoreTone(c.score)}`} title={`Virality score: ${c.score} out of 100`}>
            {c.score}
          </span>
        )}
        {busy && <span className="vs-busy">Processing…</span>}
      </div>
      <div className="vs-clip-body">
        <strong className="vs-clip-title">{c.title}</strong>
        {c.reason && <p className="vs-reason">{c.reason}</p>}
        {c.description && <p className="vs-desc">{c.description}</p>}
        {c.hashtags?.length > 0 && (
          <div className="vs-tags">
            {c.hashtags.map((t: string) => (
              <span key={t}>{t}</span>
            ))}
          </div>
        )}
        <div className="muted small vs-meta">
          {c.duration ? `${Math.round(c.duration)} s` : ''}
          {c.planned ? ` · scheduled ${c.planned}×` : ''}
          {c.doc_saved ? ' · saved as a document' : ''}
        </div>
        {c.op_status === 'failed' && c.op_error && <p className="small vs-error-text">Post-processing: {c.op_error}</p>}
      </div>
      <div className="vs-clip-actions">
        <button className="btn small" onClick={onPlan} disabled={!studio.social || busy} title={studio.social ? 'Schedule in Social Planner' : 'Social Planner is not available'}>
          <Icon name="schedule" /> Schedule
        </button>
        <button className="btn small secondary" onClick={onEdit} disabled={busy}>
          <Icon name="edit" /> Edit
        </button>
        <a className="btn small secondary" href={mediaSrc(c.video_url, '&download=1')} download title="Download" aria-label="Download">
          <Icon name="download" />
        </a>
        <button className="btn small secondary" onClick={saveDoc} title="Save as a document in the project" aria-label="Save as a document in the project">
          <Icon name="doc" />
        </button>
        <button className="btn small ghost" onClick={remove} title="Remove clip" aria-label="Remove clip">
          <Icon name="trash" />
        </button>
      </div>
    </div>
  );
}

function EditClip({ clip, job, studio, onClose, onSaved }: { clip: any; job: any; studio: Studio; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(clip.title);
  const [desc, setDesc] = useState(clip.description);
  const [tags, setTags] = useState((clip.hashtags ?? []).join(' '));
  const [preset, setPreset] = useState('hormozi');
  const [lang, setLang] = useState('');
  const [framing, setFraming] = useState('full');
  const canEdit = job.kind === 'clips' && job.status === 'completed';
  const save = async () => {
    if (await act(() => api.patch(`/api/video-studio/clips/${clip.id}`, { title, description: desc, hashtags: tags }), "Saved")) onSaved();
  };
  const op = async (body: any, ok: string) => {
    if (await act(() => api.post(`/api/video-studio/clips/${clip.id}/edit`, body), ok)) onSaved();
  };
  return (
    <Modal
      title="Edit clip"
      wide
      onClose={onClose}
      footer={
        <button className="btn" disabled={!title.trim()} onClick={save}>
          Save text
        </button>
      }
    >
      <div className="vs-edit">
        <div className="vs-edit-player">
          <video src={mediaSrc(clip.video_url, `&v=${encodeURIComponent(clip.updated_at)}`)} controls preload="metadata" playsInline />
        </div>
        <div className="vs-edit-form">
          <Field label="Title" hint={`${title.length}/100 characters for YouTube`}>
            <Input value={title} onChange={setTitle} maxLength={200} />
          </Field>
          <Field label="Description">
            <Textarea value={desc} onChange={setDesc} rows={4} />
          </Field>
          <Field label="Hashtags" hint="Separate with spaces">
            <Input value={tags} onChange={setTags} placeholder="#marketing #tipps" />
          </Field>
          {canEdit && (
            <div className="vs-ops">
              <h3>Nachbearbeiten</h3>
              <p className="muted small">Runs in OpenShorts; the clip is replaced when it finishes.</p>
              {studio.features.subtitles && (
                <div className="vs-op">
                  <Icon name="captions" />
                  <Select value={preset} onChange={setPreset} options={SUBTITLES.filter((s) => s[0] !== 'off')} />
                  <button className="btn small secondary" onClick={() => op({ op: 'subtitles', preset }, 'Updating captions…')}>
                    Untertitel setzen
                  </button>
                </div>
              )}
              {studio.dubbing && (
                <div className="vs-op">
                  <Icon name="languages" />
                  <Select value={lang} onChange={setLang} placeholder="Choose a language" options={Object.entries(studio.languages).map(([k, l]) => [k, l] as [string, string])} />
                  <button className="btn small secondary" disabled={!lang} onClick={() => op({ op: 'dub', language: lang, subtitles: preset }, 'Dubbing…')}>
                    Vertonen
                  </button>
                </div>
              )}
              {studio.features.rerender && (
                <div className="vs-op">
                  <Icon name="crop" />
                  <Select value={framing} onChange={setFraming} options={FRAMINGS} />
                  <button className="btn small secondary" onClick={() => op({ op: 'framing', framing }, 'Changing framing…')}>
                    Change framing
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

function PlanClip({ clip, studio, onClose, onDone }: { clip: any; studio: Studio; onClose: () => void; onDone: () => void }) {
  const social = useLoad(() => api.get<any>('/api/social'), []);
  const channels: any[] = (social.data?.channels ?? []).filter((c: any) => c.video && !c.disabled);
  const [sel, setSel] = useState<string[]>([]);
  const [mode, setMode] = useState<'schedule' | 'now' | 'draft'>('schedule');
  const [when, setWhen] = useState(() => {
    const d = new Date(Date.now() + 864e5);
    d.setHours(10, 0, 0, 0);
    return localInput(d);
  });
  const [caption, setCaption] = useState(() => [clip.description || clip.title, (clip.hashtags ?? []).join(' ')].filter(Boolean).join('\n\n'));
  const [title, setTitle] = useState(String(clip.title).slice(0, 100));
  const [busy, setBusy] = useState(false);
  const chosen = channels.filter((c) => sel.includes(c.id));
  const limit = chosen.reduce((m, c) => (c.limit && c.limit < m.limit ? { limit: c.limit, label: c.label } : m), { limit: Infinity, label: '' });
  const tooLong = caption.length > limit.limit;
  const hasYoutube = chosen.some((c) => c.identifier === 'youtube');
  const submit = async () => {
    if (mode === 'now' && !confirmAsk(`Publish to ${chosen.map((c) => c.name).join(', ')} now?`)) return;
    setBusy(true);
    const r = await act(() => api.post(`/api/video-studio/clips/${clip.id}/schedule`, { integration_ids: sel, type: mode, date: new Date(when).toISOString(), caption, title }));
    setBusy(false);
    if (r) {
      toast(mode === 'now' ? "Publishing" : mode === 'draft' ? 'Saved as a draft in Social Planner' : "Scheduled");
      onDone();
    }
  };
  return (
    <Modal
      title="Schedule in Social Planner"
      wide
      onClose={onClose}
      footer={
        <button className="btn" disabled={busy || !sel.length || !caption.trim() || tooLong || !studio.public_base} onClick={submit}>
          {mode === 'now' ? "Publish now" : mode === 'draft' ? "Save as draft" : "Schedule"}
        </button>
      }
    >
      {!social.data ? (
        <Spinner />
      ) : !social.data.configured ? (
        <Empty>Social Planner is not connected yet (Agency → Integrations → Postiz).</Empty>
      ) : (
        <>
          {!studio.public_base && <p className="vs-warn">Postiz fetches the video from HyperLevel, so HyperLevel must be publicly available over HTTPS (PGHL_BASE_URL).</p>}
          <Field label="Channels for this sub-account">
            {channels.length ? (
              <div className="social-pick">
                {channels.map((c) => {
                  const on = sel.includes(c.id);
                  return (
                    <button key={c.id} type="button" className={`social-chip pick${on ? ' on' : ''}`} onClick={() => setSel(on ? sel.filter((x) => x !== c.id) : [...sel, c.id])} title={c.label}>
                      <ChannelAvatar c={c} /> {c.name} <span className="muted small">{c.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="muted">No channels yet. Connect them in Social Planner (YouTube, TikTok, Instagram…).</p>
            )}
          </Field>
          {hasYoutube && (
            <Field label="YouTube-Titel" hint={`${title.length}/100`}>
              <Input value={title} onChange={setTitle} maxLength={100} />
            </Field>
          )}
          <Field label="Text" hint={<span className={tooLong ? 'vs-error-text' : undefined}>{caption.length}{Number.isFinite(limit.limit) ? ` / ${limit.limit} characters (${limit.label})` : " characters"}</span>}>
            <Textarea value={caption} onChange={setCaption} rows={5} />
          </Field>
          <div className="grid2">
            <Field label="When">
              <Select value={mode} onChange={(v) => setMode(v as any)} options={[['schedule', "Schedule"], ['now', 'Publish now'], ['draft', "As draft (approve in Postiz)"]]} />
            </Field>
            {mode === 'schedule' && (
              <Field label="Time">
                <input type="datetime-local" value={when} min={localInput(new Date())} onChange={(e) => setWhen(e.target.value)} />
              </Field>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}

// --- YouTube-Studio ------------------------------------------------------------------------------------

function SourcePicker({ studio, onStart, label }: { studio: Studio; onStart: (src: { url?: string; upload_id?: string }) => Promise<unknown>; label: string }) {
  const [mode, setMode] = useState<'url' | 'file'>('url');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    try {
      if (mode === 'file' && file) {
        setProgress(0);
        const upload_id = await uploadVideo(file, setProgress);
        await onStart({ upload_id });
      } else await onStart({ url: url.trim() });
      setUrl('');
      setFile(null);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };
  return (
    <>
      <div className="vs-seg">
        <button type="button" className={mode === 'url' ? 'on' : ''} onClick={() => setMode('url')}>
          <Icon name="link" /> Link
        </button>
        <button type="button" className={mode === 'file' ? 'on' : ''} onClick={() => setMode('file')}>
          <Icon name="upload" /> File
        </button>
      </div>
      {mode === 'url' ? (
        <Field label="Video link">
          <Input value={url} onChange={setUrl} placeholder="https://www.youtube.com/watch?v=…" />
        </Field>
      ) : (
        <DropZone file={file} onFile={setFile} maxMb={studio.max_upload_mb} />
      )}
      {progress !== null && <Progress value={progress * 100} label={`Uploading … ${Math.round(progress * 100)} %`} />}
      <button className="btn" disabled={busy || (mode === 'url' ? !/^https?:\/\/\S+$/i.test(url.trim()) : !file)} onClick={start}>
        {busy ? 'Starting …' : label}
      </button>
    </>
  );
}

function TaskList({ tasks, sel, onSel }: { tasks: any[]; sel?: string; onSel: (id: string) => void }) {
  return (
    <div className="vs-tasks">
      {tasks.map((t) => (
        <button key={t.id} type="button" className={`vs-task${sel === t.id ? ' on' : ''}`} onClick={() => onSel(t.id)}>
          <span className="vs-task-title">{t.title}</span>
          <span className="muted small">
            {ago(t.created_at)} · {t.status === 'analyzing' ? 'Analyzing…' : t.status === 'failed' ? 'Failed' : t.busy ? 'Working…' : 'Done'}
          </span>
        </button>
      ))}
    </div>
  );
}

function YoutubeStudio({ studio }: { studio: Studio }) {
  const tasks = useLoad(() => api.get<any[]>('/api/video-studio/tasks?kind=youtube'), []);
  const [selId, setSel] = useState<string>();
  const list = tasks.data ?? [];
  const cur = list.find((t) => t.id === selId) ?? list[0];
  usePoll(list.some((t) => t.busy), tasks.reload, 3000);
  const start = async (src: { url?: string; upload_id?: string }) => {
    const t = await api.post<any>('/api/video-studio/youtube', src);
    toast('Analysis started — OpenShorts is transcribing the video');
    setSel(t.id);
    await tasks.reload();
  };
  return (
    <div className="vs-layout">
      <div className="card vs-new">
        <h2>Video analysieren</h2>
        <p className="muted small">Title ideas, a chaptered description, and AI thumbnails for a long YouTube video.</p>
        {studio.features.youtube_studio ? (
          <SourcePicker studio={studio} onStart={start} label="Analysieren" />
        ) : (
          <p className="muted small">This OpenShorts version does not analyze YouTube videos. Recycled descriptions and titles from a job still appear here.</p>
        )}
        {list.length > 0 && <TaskList tasks={list} sel={cur?.id} onSel={setSel} />}
      </div>
      <div className="card">{cur ? <YoutubeTask key={cur.id} t={cur} studio={studio} reload={tasks.reload} /> : <Empty>No analysis yet.</Empty>}</div>
    </div>
  );
}

function YoutubeTask({ t, studio, reload }: { t: any; studio: Studio; reload: () => unknown }) {
  const r = t.result ?? {};
  const [title, setTitle] = useState<string>(r.description_title || r.recommended?.[0] || r.titles?.[0] || '');
  const [msg, setMsg] = useState('');
  const [prompt, setPrompt] = useState('');
  const [count, setCount] = useState('3');
  useEffect(() => {
    if (!title && r.titles?.length) setTitle(r.recommended?.[0] || r.titles[0]);
  }, [r.titles?.length]);
  const run = async (path: string, body: any, ok: string) => {
    if (await act(() => api.post(`/api/video-studio/youtube/${t.id}/${path}`, body), ok)) reload();
  };
  const del = async () => {
    if (confirmAsk('Delete this analysis?') && (await act(() => api.del(`/api/video-studio/tasks/${t.id}`), "Deleted"))) reload();
  };
  if (t.status === 'analyzing') return <Progress value={30} label="OpenShorts is loading and transcribing the video. This may take a few minutes." />;
  if (t.status === 'failed')
    return (
      <>
        <p className="vs-error-text">{t.error || "Failed"}</p>
        <button className="btn small ghost" onClick={del}>
          <Icon name="trash" /> Delete
        </button>
      </>
    );
  const refinable = t.refinable !== false;
  return (
    <div className="vs-yt">
      <div className="vs-head-row">
        <h2>{t.title}</h2>
        <button className="btn small ghost" onClick={del} aria-label="Delete analysis">
          <Icon name="trash" />
        </button>
      </div>
      {!refinable && (
        <p className="muted small">
          <Badge tone="purple">Recycled</Badge> Written from the transcript by the AI assistant.{' '}
          {t.input?.job_id && <Link to={`video-studio/${t.input.job_id}?tab=recycling`}>View job</Link>}
        </p>
      )}
      {t.error && <p className="vs-error-text">{t.error}</p>}
      {t.busy && <Progress value={60} label={{ titles: 'Writing new titles…', description: 'Writing description…', thumbnails: 'Generating thumbnails…' }[t.busy as string] ?? "Working…"} />}
      <h3>Title</h3>
      <div className="vs-titles">
        {(r.titles ?? []).map((x: string) => (
          <label key={x} className={`vs-title-opt${title === x ? ' on' : ''}`}>
            <input type="radio" name={`t-${t.id}`} checked={title === x} onChange={() => setTitle(x)} />
            <span className="vs-title-text">{x}</span>
            {r.recommended?.includes(x) && <Badge tone="green">Recommended</Badge>}
          </label>
        ))}
      </div>
      {refinable && (
        <div className="vs-inline">
          <Input value={msg} onChange={setMsg} placeholder="Request, e.g. “shorter and include a number”" />
          <button className="btn small secondary" disabled={!msg.trim() || !!t.busy} onClick={() => (run('titles', { message: msg }, 'New titles are on the way'), setMsg(''))}>
            Generate titles
          </button>
        </div>
      )}
      <Field label="Selected title">
        <Input value={title} onChange={setTitle} />
      </Field>
      <h3>Chaptered description</h3>
      {r.description ? (
        <>
          <Textarea value={r.description} onChange={() => {}} rows={8} readOnly />
          <div className="vs-inline">
            <Copy text={r.description} label="Copy description" />
            {refinable && (
              <button className="btn small secondary" disabled={!title || !!t.busy} onClick={() => run('description', { title }, 'Rewriting…')}>
                Write again
              </button>
            )}
          </div>
        </>
      ) : refinable ? (
        <button className="btn small secondary" disabled={!title || !!t.busy} onClick={() => run('description', { title }, 'Writing…')}>
          Generate description
        </button>
      ) : null}
      {studio.features.thumbnails && refinable && (
        <>
          <h3>Thumbnails</h3>
          <div className="vs-inline">
            <Input value={prompt} onChange={setPrompt} placeholder="Optional: Stil, Farben, Motiv …" />
            <Select value={count} onChange={setCount} options={['1', '2', '3', '4']} />
            <button className="btn small secondary" disabled={!title || !!t.busy} onClick={() => run('thumbnails', { title, prompt, count: Number(count) }, 'Generating thumbnails…')}>
              Erzeugen
            </button>
          </div>
          {r.thumbnails?.length > 0 && (
            <div className="vs-thumbs">
              {r.thumbnails.map((x: any, i: number) => (
                <figure key={i}>
                  <img src={mediaSrc(x.url)} alt={x.text || `Thumbnail ${i + 1}`} loading="lazy" />
                  <figcaption>
                    <span className="small">{x.why}</span>
                    <a className="btn small secondary" href={mediaSrc(x.url, '&download=1')} download>
                      <Icon name="download" />
                    </a>
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// --- AI Shorts (UGC) ----------------------------------------------------------------------------------

function UgcStudio({ studio }: { studio: Studio }) {
  const tasks = useLoad(() => api.get<any[]>('/api/video-studio/tasks?kind=ugc'), []);
  const [selId, setSel] = useState<string>();
  const [f, setF] = useState({ url: '', description: '', language: 'en', style: 'ugc', actor_gender: 'female', num_scripts: '3' });
  const [busy, setBusy] = useState(false);
  const list = tasks.data ?? [];
  const cur = list.find((t) => t.id === selId) ?? list[0];
  usePoll(list.some((t) => t.busy), tasks.reload, 3000);
  const start = async () => {
    setBusy(true);
    const t = await act(() => api.post<any>('/api/video-studio/ugc', { ...f, num_scripts: Number(f.num_scripts) }), 'Writing scripts');
    setBusy(false);
    if (t) (setSel(t.id), tasks.reload());
  };
  return (
    <div className="vs-layout">
      <div className="card vs-new">
        <h2>AI short from a product</h2>
        <p className="muted small">OpenShorts writes scripts and generates a video with an AI actor, voice, B-roll, and captions — currently in English or Spanish.</p>
        <Field label="Product or website link">
          <Input value={f.url} onChange={(v) => setF({ ...f, url: v })} placeholder="https://…" />
        </Field>
        <Field label="… or a description">
          <Textarea value={f.description} onChange={(v) => setF({ ...f, description: v })} rows={3} placeholder="What you offer, who it is for, and what makes it special" />
        </Field>
        <div className="grid2">
          <Field label="Language">
            <Select value={f.language} onChange={(v) => setF({ ...f, language: v })} options={[['en', "English"], ['es', "Spanish"]]} />
          </Field>
          <Field label="Style">
            <Select value={f.style} onChange={(v) => setF({ ...f, style: v })} options={[['ugc', 'Authentic (UGC)'], ['educational', 'Educational'], ['shock', 'Surprise'], ['story', 'Story'], ['comparison', 'Before / after']]} />
          </Field>
          <Field label="Darsteller">
            <Select value={f.actor_gender} onChange={(v) => setF({ ...f, actor_gender: v })} options={[['female', 'Frau'], ['male', 'Mann']]} />
          </Field>
          <Field label="Skripte">
            <Select value={f.num_scripts} onChange={(v) => setF({ ...f, num_scripts: v })} options={['1', '2', '3']} />
          </Field>
        </div>
        <button className="btn" disabled={busy || (!/^https?:\/\/\S+$/i.test(f.url.trim()) && f.description.trim().length < 10)} onClick={start}>
          Write scripts
        </button>
        {!studio.ai_shorts && <p className="vs-warn small">Video generation requires fal.ai and ElevenLabs keys in OpenShorts (Agency → Integrations → OpenShorts). Scripts can still be generated without them.</p>}
        {list.length > 0 && <TaskList tasks={list} sel={cur?.id} onSel={setSel} />}
      </div>
      <div className="card">{cur ? <UgcTask key={cur.id} t={cur} studio={studio} reload={tasks.reload} /> : <Empty>No scripts yet.</Empty>}</div>
    </div>
  );
}

function UgcTask({ t, studio, reload }: { t: any; studio: Studio; reload: () => unknown }) {
  const r = t.result ?? {};
  const [modeOf, setModeOf] = useState<Record<number, string>>({});
  const generate = async (i: number) => {
    const job = await act(() => api.post<any>(`/api/video-studio/ugc/${t.id}/generate`, { script_index: i, video_mode: modeOf[i] ?? 'lowcost' }), 'Generating video — it will appear under “Video shorts”');
    if (job) reload();
  };
  if (t.status === 'analyzing') return <Progress value={30} label="Writing scripts…" />;
  if (t.status === 'failed') return <p className="vs-error-text">{t.error || "Failed"}</p>;
  return (
    <div className="vs-ugc">
      <h2>{r.product || t.title}</h2>
      {t.error && <p className="vs-error-text">{t.error}</p>}
      {(r.scripts ?? []).map((s: any, i: number) => (
        <div key={i} className="vs-script">
          <div className="vs-head-row">
            <strong>{s.title || `Script ${i + 1}`}</strong>
            {s.duration_seconds && <span className="muted small">ca. {s.duration_seconds} s</span>}
          </div>
          {s.hook_text && <p className="vs-hook">„{s.hook_text}“</p>}
          {s.full_narration && <p className="small">{s.full_narration}</p>}
          {s.caption && <p className="muted small">{s.caption}</p>}
          {Array.isArray(s.hashtags) && (
            <div className="vs-tags">
              {s.hashtags.map((h: string) => (
                <span key={h}>{h.startsWith('#') ? h : `#${h}`}</span>
              ))}
            </div>
          )}
          <div className="vs-inline">
            <Select value={modeOf[i] ?? 'lowcost'} onChange={(v) => setModeOf({ ...modeOf, [i]: v })} options={[['lowcost', 'Low cost (about $0.65)'], ['premium', 'Premium (about $2)']]} />
            <button className="btn small" disabled={!studio.ai_shorts} onClick={() => generate(i)}>
              <Icon name="sparkles" /> Video erzeugen
            </button>
          </div>
        </div>
      ))}
      {r.jobs?.length > 0 && (
        <p className="small">
          Erzeugte Videos:{' '}
          {r.jobs.map((id: string, i: number) => (
            <Link key={id} to={`video-studio/${id}`}>
              Video {i + 1}
              {i < r.jobs.length - 1 ? ', ' : ''}
            </Link>
          ))}
        </p>
      )}
    </div>
  );
}

// --- agency: connection card ----------------------------------------------------------------------------

export function OpenShortsSetup() {
  const s = useLoad(() => api.get<any>('/api/agency/video-studio'), []);
  const [url, setUrl] = useState<string | null>(null);
  const [key, setKey] = useState('');
  const [eleven, setEleven] = useState('');
  const [fal, setFal] = useState('');
  const [maxMb, setMaxMb] = useState<string | null>(null);
  const [maxActive, setMaxActive] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!s.data) return <Spinner />;
  const v = s.data;
  const save = async (extra: any = {}) => {
    setBusy(true);
    const r = await act(
      () =>
        api.patch('/api/agency/video-studio', {
          url: url ?? v.url,
          ...(key ? { api_key: key } : {}),
          ...(eleven ? { elevenlabs_key: eleven } : {}),
          ...(fal ? { fal_key: fal } : {}),
          ...(maxMb !== null ? { max_upload_mb: Number(maxMb) } : {}),
          ...(maxActive !== null ? { max_active: Number(maxActive) } : {}),
          ...extra,
        }),
      "Saved",
    );
    setBusy(false);
    if (r) {
      s.setData(r);
      setKey('');
      setEleven('');
      setFal('');
      setUrl(null);
    }
  };
  const test = async () => {
    setBusy(true);
    const r = await act(() => api.post('/api/agency/video-studio/test'), 'Connection successful');
    setBusy(false);
    void r;
    s.reload();
  };
  const i = v.info;
  const FEATURE_LABELS: [string, string][] = [
    ['uploads', 'File uploads'],
    ['youtube_studio', 'YouTube Studio'],
    ['thumbnails', 'Thumbnails'],
    ['ai_shorts', 'AI shorts'],
    ['translate', 'Voiceover'],
    ['subtitles', 'Subtitle styles'],
    ['rerender', 'Crop'],
  ];
  const clear = (field: string) => save({ [field]: null });
  return (
    <div className="card vs-setup" data-tour="integrations-openshorts">
      <h2>
        <Icon name="studio" /> OpenShorts (Video-Studio)
      </h2>
      <p className="muted small">Creates captioned shorts from long videos. Self-host OpenShorts alongside HyperLevel (template: deploy/openshorts/docker-compose.yml) or use the hosted openshorts.app API.</p>
      <Field label="Address" hint="Self-hosted: the backend on the Docker network, e.g. http://openshorts:8000 · hosted: https://api.openshorts.app">
        <Input value={url ?? v.url} onChange={setUrl} placeholder="http://openshorts:8000" />
      </Field>
      <Field label="API key (openshorts.app only)" hint="openshorts.app → Account → API keys (osk_…). Leave blank when self-hosting, and do not expose the backend publicly.">
        <div className="vs-inline">
          <Input type="password" value={key} onChange={setKey} placeholder={v.key_set ? `•••••••• ${v.key_hint} (saved)` : ''} autoComplete="off" />
          {v.key_set && v.key_hint !== 'Umgebung' && (
            <button className="btn small ghost" onClick={() => clear('api_key')}>
              Remove
            </button>
          )}
        </div>
      </Field>
      <details className="vs-details">
        <summary>Custom keys for dubbing and AI shorts (optional)</summary>
        <p className="muted small">Configure Gemini (or LLM_BASE_URL) in the OpenShorts environment. OpenShorts accepts ElevenLabs and fal.ai keys per request; HyperLevel stores them encrypted and sends them securely. <SignupLink id="gemini" label="Create a Gemini account" /></p>
        <Field label="ElevenLabs key" hint={<>AI dubbing into other languages and voices for AI shorts <SignupLink id="elevenlabs" /></>}>
          <div className="vs-inline">
            <Input type="password" value={eleven} onChange={setEleven} placeholder={v.elevenlabs_set ? `•••••••• ${v.elevenlabs_hint} (saved)` : ''} autoComplete="off" />
            {v.elevenlabs_set && (
              <button className="btn small ghost" onClick={() => clear('elevenlabs_key')}>
                Remove
              </button>
            )}
          </div>
        </Field>
        <Field label="fal.ai key" hint={<>AI actors, lip-sync video, and B-roll for AI shorts <SignupLink id="fal" /></>}>
          <div className="vs-inline">
            <Input type="password" value={fal} onChange={setFal} placeholder={v.fal_set ? `•••••••• ${v.fal_hint} (saved)` : ''} autoComplete="off" />
            {v.fal_set && (
              <button className="btn small ghost" onClick={() => clear('fal_key')}>
                Remove
              </button>
            )}
          </div>
        </Field>
      </details>
      <div className="grid2">
        <Field label="Maximum file size (MB)" hint="OpenShorts accepts files up to 2048 MB">
          <Input type="number" min={10} max={2048} value={maxMb ?? v.max_upload_mb} onChange={setMaxMb} />
        </Field>
        <Field label="Laufende Jobs je Sub-Account">
          <Input type="number" min={1} max={20} value={maxActive ?? v.max_active} onChange={setMaxActive} />
        </Field>
      </div>
      <div className="vs-inline">
        <button className="btn" disabled={busy} onClick={() => save()}>
          Save and test
        </button>
        {v.configured && (
          <button className="btn secondary" disabled={busy} onClick={test}>
            Test connection
          </button>
        )}
      </div>
      {v.configured && (
        <div className="vs-status">
          {v.error ? (
            <p>
              <Badge tone="red">Error</Badge> <span className="small">{v.error}</span>
            </p>
          ) : i ? (
            <>
              <p>
                <Badge tone="green">Connected</Badge> <span className="small">{i.mode === 'hosted' ? `openshorts.app${i.plan ? ` · plan ${i.plan}` : ''}${i.minutes_remaining !== null && i.minutes_remaining !== undefined ? ` · ${i.minutes_remaining} minutes remaining` : ''}` : `Self-hosted${i.local_llm ? ` · custom LLM ${i.local_llm}` : ''}`}</span>
              </p>
              <div className="vs-feats">
                {FEATURE_LABELS.map(([k, l]) => (
                  <span key={k} className={i.features?.[k] ? 'on' : ''}>
                    {i.features?.[k] ? '✓' : '–'} {l}
                  </span>
                ))}
              </div>
              <p className="muted small">
                {v.webhooks ? 'Completion updates arrive through a signed webhook; HyperLevel also checks periodically.' : `HyperLevel is not publicly reachable at ${v.base_url}. Status is polled every 20 seconds, and Postiz can fetch clips only through an HTTPS address.`}
                {i.retention_hours ? ` OpenShorts retains jobs for ${hours(i.retention_hours)} (JOB_RETENTION_SECONDS).` : ''}
                {!i.youtube_urls ? ' YouTube links are disabled on this instance.' : ''}
              </p>
            </>
          ) : (
            <p className="muted small">Not tested yet.</p>
          )}
        </div>
      )}
    </div>
  );
}

// --- workflow step ----------------------------------------------------------------------------------------

export function ShortsStep({ step, set }: { step: any; set: (patch: any) => void }) {
  return (
    <>
      <Field label="Video link (placeholders allowed)" hint="YouTube or a direct MP4 URL">
        <Input value={step.url} onChange={(v) => set({ url: v })} placeholder="{{contact.custom.video_url}}" />
      </Field>
      <Field label="Title (optional)">
        <Input value={step.title} onChange={(v) => set({ title: v })} placeholder="Video from {{contact.first_name}}" />
      </Field>
      <div className="grid2">
        <Field label="Number of clips">
          <Select value={String(step.clips ?? '')} onChange={(v) => set({ clips: v ? Number(v) : undefined })} options={[['', 'KI entscheidet'], ...Array.from({ length: 10 }, (_, i) => [String(i + 1), String(i + 1)] as [string, string])]} />
        </Field>
        <Field label="Layout">
          <Select value={step.layout ?? 'auto'} onChange={(v) => set({ layout: v })} options={LAYOUTS} />
        </Field>
        <Field label="Captions">
          <Select value={step.subtitles ?? 'default'} onChange={(v) => set({ subtitles: v })} options={SUBTITLES} />
        </Field>
        <div className="field">
          <span>&nbsp;</span>
          <Check checked={step.hook !== false} onChange={(v) => set({ hook: v })} label="Show hook text" />
        </div>
      </div>
      <p className="muted small">Starts a job in this sub-account’s video studio. When it finishes, the “Shorts ready” trigger runs for the same contact.</p>
      <MergeHint />
    </>
  );
}
