import { useMemo, useRef, useState } from 'react';
import { DEFAULT_SCHEDULE, upcomingSessions, type Schedule } from '../../../server/services/webinar-schedule';
import { MoreFields } from '../areas/fields';
import { webinarMoreValues } from '../areas/marketing-fields';
import { api, currentLocation } from '../api';
import { useTags } from '../tags';
import { Check, CodeBox, Field, Input, Select, TagInput, Textarea, Badge, toast, toastError, useLoad } from '../ui';
import { Section, WEEKDAYS, fileDuration, fmtDuration, fmtSession, parseDuration, videoLabel, zones } from './WebinarKit';

/** The editor tabs for basics, scheduling, and registration. They update the current webinar form through `set(path, value)`. */

export interface TabProps {
  form: any;
  set: (path: string, value: unknown) => void;
  w: any;
}

// --- Grunddaten ----------------------------------------------------------------------------------------

const SOURCES: [string, string][] = [
  ['upload', "Upload file"],
  ['url', 'Link (MP4, WebM, or HLS)'],
  ['youtube', 'YouTube'],
  ['vimeo', 'Vimeo'],
  ['studio', "Video studio"],
];

const kindOf = (v: any) => (v?.type === 'studio_clip' || v?.type === 'studio_upload' ? 'studio' : v?.type && v.type !== 'none' ? v.type : '');

function VideoPicker({ form, set, w, reload }: TabProps & { reload: () => void }) {
  const [kind, setKind] = useState<string>(kindOf(form.video) || 'upload');
  const [progress, setProgress] = useState<number | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const assets = useLoad(() => api.get('/api/webinars/studio-assets').catch(() => ({ clips: [], uploads: [] })), []);
  const v = form.video ?? { type: 'none' };

  const upload = async (f: File) => {
    try {
      const secs = await fileDuration(f);
      setProgress(0);
      const start = await api.post(`/api/webinars/${w.id}/video/upload`, { name: f.name, size: f.size });
      for (let off = 0; off < f.size; off += start.chunk_size) {
        const r = await fetch(`/api/webinars/${w.id}/video/upload/${start.id}?offset=${off}`, { method: 'PUT', headers: { 'x-pghl': '1', 'x-location-id': currentLocation(), 'content-type': 'application/octet-stream' }, body: f.slice(off, off + start.chunk_size), credentials: 'same-origin' });
        if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as any).error || `Error ${r.status}`);
        setProgress(Math.min(1, (off + start.chunk_size) / f.size));
      }
      if (secs && !form.duration_s) set('duration_s', secs);
      toast("Video uploaded");
      reload();
    } catch (e) {
      toastError(e);
    } finally {
      setProgress(null);
      if (file.current) file.current.value = '';
    }
  };

  return (
    <div data-tour="webinar-video">
      <Field label="Video source" hint="The video plays at its scheduled time for everyone who registered, and viewers cannot skip ahead.">
        <Select value={kind} onChange={(k) => (setKind(k), k !== kindOf(v) && set('video', { type: 'none' }))} options={SOURCES} />
      </Field>
      {kind === 'upload' && (
        <Field label="Video file" hint="MP4, MOV, WebM, MKV, or Ogg. Large files are uploaded in chunks.">
          <div className="row" style={{ alignItems: 'center' }}>
            <input ref={file} type="file" accept="video/*,.mkv" disabled={progress !== null} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            {progress !== null && <progress value={progress} max={1} style={{ width: 160 }} aria-label="Progress" />}
          </div>
          {v.type === 'upload' && <small className="muted">Current: {videoLabel(v)}</small>}
        </Field>
      )}
      {kind === 'url' && (
        <Field label="Video link" hint="Direct HTTPS link to an MP4/WebM file or HLS playlist (.m3u8). Chrome and Firefox play HLS with the optional hls.js library; see docs/webinars.md.">
          <Input value={v.type === 'url' ? v.url : ''} placeholder="https://…/webinar.mp4" onChange={(url) => set('video', { type: 'url', url })} />
        </Field>
      )}
      {(kind === 'youtube' || kind === 'vimeo') && (
        <Field label={kind === 'youtube' ? 'YouTube link or video ID' : 'Vimeo link or video ID'} hint="Embedded videos start at the right time but are not kept in sync. Use a video file for precise playback.">
          <Input value={v.type === kind ? (v.id ?? '') : ''} placeholder={kind === 'youtube' ? 'https://youtu.be/…' : 'https://vimeo.com/…'} onChange={(id) => set('video', { type: kind, id })} />
        </Field>
      )}
      {kind === 'studio' && (
        <Field label="From Video Studio" hint="Finished clips and uploads from this sub-account.">
          <Select
            value={v.type === 'studio_clip' ? `clip:${v.clip_id}` : v.type === 'studio_upload' ? `up:${v.upload_id}` : ''}
            placeholder="Choose a video…"
            onChange={(x) => {
              const [t, id] = x.split(':');
              const clip = (assets.data?.clips ?? []).find((c: any) => c.id === id);
              if (t === 'clip') {
                set('video', { type: 'studio_clip', clip_id: id, title: clip?.title ?? '' });
                if (clip?.duration_s && !form.duration_s) set('duration_s', clip.duration_s);
              } else if (t === 'up') set('video', { type: 'studio_upload', upload_id: id, name: (assets.data?.uploads ?? []).find((u: any) => u.id === id)?.name ?? '' });
            }}
            options={[
              ...(assets.data?.clips ?? []).map((c: any) => [`clip:${c.id}`, `Clip: ${c.title || c.id}`] as [string, string]),
              ...(assets.data?.uploads ?? []).map((u: any) => [`up:${u.id}`, `Upload: ${u.name}`] as [string, string]),
            ]}
          />
        </Field>
      )}
    </div>
  );
}

export function BasicsTab({ form, set, w, reload }: TabProps & { reload: () => void }) {
  const [dur, setDur] = useState<string | null>(null);
  const shown = dur ?? (form.duration_s ? fmtDuration(form.duration_s) : '');
  return (
    <>
      <Section title="Webinar details">
        <Field label="Title *" tour="webinar-title">
          <Input value={form.title} onChange={(v) => set('title', v)} maxLength={160} />
        </Field>
        <Field label="Description" hint="Appears on the registration page. Separate paragraphs with a blank line.">
          <Textarea value={form.description} onChange={(v) => set('description', v)} rows={5} />
        </Field>
        <Field label="Presenter">
          <Input value={form.presenter_name} onChange={(v) => set('presenter_name', v)} placeholder="Erika Muster" />
        </Field>
        <MoreFields id="webinar-basics" values={webinarMoreValues(form, DEFAULT_SCHEDULE).basics}>
          <Field label="Photo URL" hint="HTTPS address of an image, such as one from the media library.">
            <Input value={form.presenter_photo} onChange={(v) => set('presenter_photo', v)} placeholder="https://…/foto.jpg" />
          </Field>
          <Field label="Registration page address" hint="Use lowercase letters, numbers, and hyphens only.">
            <div className="row" style={{ alignItems: 'center', flexWrap: 'nowrap' }}>
              <span className="muted small" style={{ whiteSpace: 'nowrap' }}>{location.origin}/w/</span>
              <Input value={form.slug} onChange={(v) => set('slug', v)} />
            </div>
          </Field>
        </MoreFields>
      </Section>
      <Section title="Video" tour="webinar-source">
        <VideoPicker form={form} set={set} w={w} reload={reload} />
        <Field label="Duration" hint="Minutes or mm:ss, such as 45 or 45:30. The page reads the duration from video files automatically.">
          <div data-tour="webinar-duration">
            <Input
              value={shown}
              placeholder="45:00"
              onChange={(v) => {
                setDur(v);
                const n = parseDuration(v);
                if (n !== null) set('duration_s', n);
                else if (v.trim() === '') set('duration_s', 0);
              }}
            />
          </div>
        </Field>
        {dur !== null && parseDuration(dur) === null && dur.trim() !== '' && <p className="wb-err">Enter the duration in minutes (45) or as mm:ss (45:30).</p>}
      </Section>
    </>
  );
}

// --- Schedule -----------------------------------------------------------------------------------------

function WeekdayChips({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="chips" role="group" aria-label="Weekdays">
      {WEEKDAYS.map(([k, l]) => (
        <button key={k} type="button" className={`chip${value.includes(k) ? ' on' : ''}`} aria-pressed={value.includes(k)} onClick={() => onChange(value.includes(k) ? value.filter((d) => d !== k) : [...value, k])}>
          {l}
        </button>
      ))}
    </div>
  );
}

function ListEditor({ items, onChange, render, blank, add }: { items: string[]; onChange: (v: string[]) => void; render: (v: string, set: (x: string) => void) => React.ReactNode; blank: string; add: string }) {
  return (
    <div className="wb-list">
      {items.map((it, i) => (
        <div className="wb-line" key={i}>
          {render(it, (x) => onChange(items.map((y, j) => (j === i ? x : y))))}
          <button type="button" className="icon-btn" aria-label="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))}>
            ✕
          </button>
        </div>
      ))}
      <button type="button" className="btn small secondary" onClick={() => onChange([...items, blank])}>
        {add}
      </button>
    </div>
  );
}

export function ScheduleTab({ form, set, w }: TabProps) {
  const s: Schedule = form.schedule;
  const tz = s.tz || w.tz || 'Europe/Berlin';
  const all = useMemo(zones, []);
  const preview = useMemo(() => {
    try {
      return upcomingSessions(s, tz, new Date(), { limit: 8 });
    } catch {
      return [];
    }
  }, [s, tz]);
  const kindLabel: Record<string, string> = { fixed: 'Recurring session', date: 'One-time session', jit: 'Just in time', ondemand: 'On demand' };
  return (
    <>
      <div data-tour="webinar-schedule">
        <Section title="Recurring schedule" hint="For example, every Monday and Thursday at 7:00 PM.">
          <Check checked={s.fixed.enabled} onChange={(v) => set('schedule.fixed.enabled', v)} label="Offer set weekdays and times" />
          {s.fixed.enabled && (
            <>
              <Field label="Weekdays">
                <WeekdayChips value={s.fixed.weekdays} onChange={(v) => set('schedule.fixed.weekdays', v)} />
              </Field>
              <Field label="Times">
                <ListEditor items={s.fixed.times} onChange={(v) => set('schedule.fixed.times', v)} blank="19:00" add="+ Time" render={(v, c) => <input type="time" value={v} onChange={(e) => c(e.target.value)} aria-label="Time" />} />
              </Field>
              <Field label="How many days in advance">
                <Input type="number" min={1} max={90} value={s.horizon_days} onChange={(v) => set('schedule.horizon_days', Number(v) || 14)} />
              </Field>
            </>
          )}
        </Section>
        <Section title="One-time sessions" hint="Add specific dates alongside or instead of the recurring schedule.">
          <ListEditor items={s.dates} onChange={(v) => set('schedule.dates', v)} blank={`${new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10)}T19:00`} add="+ Session" render={(v, c) => <input type="datetime-local" value={v} onChange={(e) => c(e.target.value)} aria-label="Date and time" />} />
        </Section>
      </div>
      {/* Additional schedule types, time zone, blocked dates, and seats */}
      <MoreFields id="webinar-schedule" label="More schedule options, time zone, and capacity" values={webinarMoreValues(form, DEFAULT_SCHEDULE).schedule}>
        <Section title="Time zone" hint="Times below use this time zone. Visitors automatically see sessions in their own time zone.">
          <Field label="Session time zone">
            <Select value={s.tz} onChange={(v) => set('schedule.tz', v)} placeholder={`Same as sub-account (${w.tz ?? 'Europe/Berlin'})`} options={all} />
          </Field>
        </Section>
        <Section title="Frequent start times" hint="The next session always starts within a few minutes, such as every 15 minutes between 9:00 AM and 9:00 PM.">
          <Check checked={s.jit.enabled} onChange={(v) => set('schedule.jit.enabled', v)} label="Offer frequent start times" />
          {s.jit.enabled && (
            <>
              <div className="grid3">
                <Field label="Every … minutes">
                  <Select value={String(s.jit.every_min)} onChange={(v) => set('schedule.jit.every_min', Number(v))} options={['5', '10', '15', '20', '30', '45', '60', '90', '120'].map((m) => [m, `${m} minutes`] as [string, string])} />
                </Field>
                <Field label="From">
                  <input type="time" value={s.jit.from} onChange={(e) => set('schedule.jit.from', e.target.value)} />
                </Field>
                <Field label="Until">
                  <input type="time" value={s.jit.to === '24:00' ? '23:59' : s.jit.to} onChange={(e) => set('schedule.jit.to', e.target.value)} />
                </Field>
              </div>
              <Field label="On weekdays">
                <WeekdayChips value={s.jit.weekdays} onChange={(v) => set('schedule.jit.weekdays', v)} />
              </Field>
            </>
          )}
        </Section>
        <Section title="Start immediately" hint="Registrants enter the room right away, and the video starts from the beginning for them.">
          <Check checked={s.ondemand.enabled} onChange={(v) => set('schedule.ondemand.enabled', v)} label="Offer a Start now option" />
        </Section>
        <Section title="Blocked dates" hint="No sessions are offered on these dates, for example during holidays or time off. A date range runs from…to….">
          <ListEditor
            items={s.blackout}
            onChange={(v) => set('schedule.blackout', v)}
            blank={new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10)}
            add="+ Blocked date"
            render={(v, c) => {
              const [a, z] = v.split('..');
              return (
                <span className="row" style={{ alignItems: 'center', gap: 6 }}>
                  <input type="date" value={a} onChange={(e) => c(z ? `${e.target.value}..${z}` : e.target.value)} aria-label="From" />
                  <span className="muted small">to</span>
              <input type="date" value={z ?? ''} min={a} onChange={(e) => c(e.target.value ? `${a}..${e.target.value}` : a)} aria-label="To (optional)" />
                </span>
              );
            }}
          />
        </Section>
      <Section title="Capacity and late entry">
          <div className="grid2">
            <Field label="Seats per session" hint="0 = unlimited. Full sessions appear as sold out on the registration page.">
              <Input type="number" min={0} value={s.max_per_session} onChange={(v) => set('schedule.max_per_session', Math.max(0, Number(v) || 0))} />
            </Field>
            <Field label="Late entry" hint="Late arrivals join at the video's current position.">
              <Select
                value={String(s.late_join_min)}
                onChange={(v) => set('schedule.late_join_min', Number(v))}
                options={[
                  ['0', 'On time only'],
                  ['5', 'up to 5 minutes after start'],
                  ['15', 'up to 15 minutes after start'],
                  ['30', 'up to 30 minutes after start'],
                  ['60', 'up to 60 minutes after start'],
                  ['9999', 'Until the end'],
                ]}
              />
            </Field>
          </div>
        </Section>
      </MoreFields>
      <Section title="Upcoming sessions" tour="webinar-sessions-preview" hint={`This is how visitors see sessions in the ${tz} time zone.`}>
        {preview.length ? (
          <ul className="wb-sessions">
            {preview.map((p) => (
              <li key={p.start}>
                <b>{p.kind === 'ondemand' ? 'Start now' : fmtSession(p.start, tz)}</b> <Badge tone={p.kind === 'ondemand' ? 'purple' : p.kind === 'jit' ? 'blue' : 'gray'}>{kindLabel[p.kind]}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No sessions have been scheduled.</p>
        )}
      </Section>
    </>
  );
}

// --- Registration --------------------------------------------------------------------------------------

export function RegistrationTab({ form, set, w }: TabProps) {
  const r = form.settings.registration;
  const tags = useTags();
  const forms = useLoad(() => api.get<any[]>('/api/forms').catch(() => []), []);
  const t = form.settings.tags;
  const TAGS: [string, string][] = [
    ['attended', "Attended webinar"],
    ['missed', "Missed webinar"],
    ['cta', 'Clicked the offer'],
    ['purchased', 'Purchased after the offer'],
    ['replay', 'Watched the replay'],
  ];
  const more = webinarMoreValues(form, DEFAULT_SCHEDULE);
  return (
    <>
      <Section title="Registration page" tour="webinar-registration" hint="Visitors choose a session and enter their name and email. The page always describes the webinar as automated.">
        <Field label="Consent text" hint="Required. Explain how the information will be used.">
          <Textarea value={r.consent_text} onChange={(v) => set('settings.registration.consent_text', v)} rows={3} />
        </Field>
        <Check checked={r.ask_phone} onChange={(v) => set('settings.registration.ask_phone', v)} label="Ask for a phone number (for SMS reminders)" />
        {r.ask_phone && (
          <>
            <Check checked={r.phone_required} onChange={(v) => set('settings.registration.phone_required', v)} label="Require a phone number" />
            <Field label="SMS consent text" hint="Shown only when a phone number is entered and at least one SMS reminder is enabled.">
              <Input value={r.sms_consent_text} onChange={(v) => set('settings.registration.sms_consent_text', v)} />
            </Field>
          </>
        )}
        <Field label="Thank-you message after registration">
          <Textarea value={r.thanks_text} onChange={(v) => set('settings.registration.thanks_text', v)} rows={2} />
        </Field>
        <Check checked={r.notify_team} onChange={(v) => set('settings.registration.notify_team', v)} label="Email the team about each registration" />
        <MoreFields id="webinar-registration" values={more.registration}>
          <Field label="Headline (optional)" hint="Replaces the title as the main heading. “Live” is not allowed because this webinar is automated.">
            <Input value={r.headline} onChange={(v) => set('settings.registration.headline', v)} />
          </Field>
          <Field label="Button text">
            <Input value={r.button_text} onChange={(v) => set('settings.registration.button_text', v)} />
          </Field>
          <Field label="Redirect after registration (optional)" hint="An HTTPS link, such as a custom thank-you page.">
            <Input value={r.redirect_url} placeholder="https://…" onChange={(v) => set('settings.registration.redirect_url', v)} />
          </Field>
        </MoreFields>
      </Section>
      <Section title="Tags" hint="Tags are added to the contact and can trigger automations (“Tag added”).">
        <Field label="On registration">
          <TagInput value={r.tags} onChange={(v) => set('settings.registration.tags', v)} suggestions={tags} />
        </Field>
        <MoreFields id="webinar-tags" label="Tags for attendance, offer, and replay" values={more.tags}>
          {TAGS.map(([k, label]) => (
            <Field key={k} label={label}>
              <TagInput value={t[k]} onChange={(v) => set(`settings.tags.${k}`, v)} suggestions={tags} />
            </Field>
          ))}
        </MoreFields>
      </Section>
      <Section title="Registration forms" hint="Anyone who submits one of these forms is automatically registered for the next available session. This is useful for funnel pages with a custom form.">
        {(forms.data ?? []).length ? (
          (forms.data ?? []).map((f: any) => (
            <Check key={f.id} checked={r.form_ids.includes(f.id)} onChange={(on) => set('settings.registration.form_ids', on ? [...r.form_ids, f.id] : r.form_ids.filter((x: string) => x !== f.id))} label={f.name} />
          ))
        ) : (
          <p className="muted">No forms are available yet.</p>
        )}
      </Section>
      <Section title="Embed" hint="Link directly to the registration page or embed it as an HTML block on a funnel page. Its height adjusts automatically.">
        <Field label="Link">
          <CodeBox text={w.urls?.page ?? ''} />
        </Field>
        <Field label="Embed code for a funnel page">
          <CodeBox text={w.urls?.embed ?? ''} />
        </Field>
      </Section>
    </>
  );
}


