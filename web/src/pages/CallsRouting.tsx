import { useRef, useState } from 'react';
import { Icon } from '../icons';
import { api } from '../api';
import { Badge, Check, Empty, Field, Input, Modal, Select, Spinner, Stat, Textarea, act, confirmAsk, toast, useLoad } from '../ui';
import { Callout, Item, Panel } from './CreatorKit';
import { dur, pct, splitList, uploadRaw } from './CallsKit';
import { SortableGrid } from '../sortable/Sortable';

/**
 * Behind "Phone menus": schedules (business hours, holidays, special hours), call groups and queues (simultaneous, sequential,
 * round robin; hold music, wait time, overflow) and audio (prompts, hold music, voicemail drops). Docs: docs/telephony.md.
 */

interface Meta {
  users: { id: string; name: string }[];
  groups: { id: string; name: string; kind: string }[];
  schedules: { id: string; name: string }[];
  states: { code: string; name: string }[];
}

const DAYS: [string, string][] = [
  ['mon', "Monday"],
  ['tue', "Tuesday"],
  ['wed', "Wednesday"],
  ['thu', "Thursday"],
  ['fri', "Friday"],
  ['sat', "Saturday"],
  ['sun', "Sunday"],
];

// --- schedules ----------------------------------------------------------------------------------------------------------------

function ScheduleDialog({ initial, meta, onClose, onSaved }: { initial: any | null; meta: Meta; onClose: () => void; onSaved: () => void }) {
  const [s, setS] = useState<any>(() =>
    initial
      ? JSON.parse(JSON.stringify(initial))
      : { name: '', hours: Object.fromEntries(DAYS.map(([k]) => [k, k === 'sat' || k === 'sun' ? [] : [{ from: '09:00', to: '17:00' }]])), holidays: [], german_holidays: { enabled: true, state: '' } },
  );
  const [year, setYear] = useState<any>(null);
  const set = (p: any) => setS({ ...s, ...p });
  const setDay = (k: string, iv: { from: string; to: string }[]) => set({ hours: { ...s.hours, [k]: iv } });
  const save = async () => {
    const body = { name: s.name, hours: s.hours, holidays: s.holidays, german_holidays: s.german_holidays };
    const r = await act(() => (initial ? api.put(`/api/telephony/schedules/${initial.id}`, body) : api.post('/api/telephony/schedules', body)), "Saved");
    if (r) {
      onSaved();
      onClose();
    }
  };
  const showYear = async () => {
    const y = new Date().getFullYear();
    const r = await act(() => api.get(`/api/telephony/schedules/holidays?year=${y}&state=${s.german_holidays.state}`));
    if (r) setYear(r);
  };
  return (
    <Modal
      title={initial ? `Schedule: ${initial.name}` : 'New schedule'}
      wide
      onClose={onClose}
      footer={
        <button className="btn" disabled={!s.name.trim()} onClick={save}>
          Save
        </button>
      }
    >
      <Field label="Name" hint="For example, “Office” or “Support, weekdays.”">
        <Input value={s.name} onChange={(v) => set({ name: v })} maxLength={80} />
      </Field>
      <h4 style={{ margin: '4px 0 8px' }}>Business hours</h4>
      <div className="tl-days">
        {DAYS.map(([k, label]) => {
          const iv: { from: string; to: string }[] = s.hours[k] ?? [];
          return (
            <div className="tl-day" key={k}>
              <span className="day">
                <Check checked={iv.length > 0} onChange={(on) => setDay(k, on ? [{ from: '09:00', to: '17:00' }] : [])} label={label} />
              </span>
              {iv.map((x, i) => (
                <span className="cr-line" key={i}>
                  <Input type="time" value={x.from} onChange={(v) => setDay(k, iv.map((y, j) => (j === i ? { ...y, from: v } : y)))} aria-label={`${label} from`} />
                  <span className="muted">to</span>
                  <Input type="time" value={x.to} onChange={(v) => setDay(k, iv.map((y, j) => (j === i ? { ...y, to: v } : y)))} aria-label={`${label} until`} />
                  {iv.length > 1 && (
                    <button className="icon-btn" aria-label="Remove time range" onClick={() => setDay(k, iv.filter((_, j) => j !== i))}>
                      ✕
                    </button>
                  )}
                </span>
              ))}
              {iv.length > 0 && iv.length < 4 && (
                <button className="btn small secondary" onClick={() => setDay(k, [...iv, { from: '13:00', to: '17:00' }])}>
                  ＋ Add break
                </button>
              )}
            </div>
          );
        })}
      </div>
      <p className="muted small">A time range that crosses midnight (10:00 PM to 2:00 AM) runs until the next morning.</p>
      <h4 style={{ margin: '14px 0 8px' }}>Holidays</h4>
      <Check checked={s.german_holidays.enabled} onChange={(on) => set({ german_holidays: { ...s.german_holidays, enabled: on } })} label="Close on public holidays" />
      {s.german_holidays.enabled && (
        <div className="cr-form-row">
          <Field label="State" hint="If you do not select a state, only nationwide holidays apply.">
            <Select value={s.german_holidays.state} onChange={(v) => set({ german_holidays: { ...s.german_holidays, state: v } })} placeholder="Nationwide only" options={meta.states.map((x) => [x.code, x.name])} />
          </Field>
          <Field label="Preview">
            <button type="button" className="btn secondary" onClick={showYear}>
              Show this year's holidays
            </button>
          </Field>
        </div>
      )}
      {year && (
        <div className="tl-tags">
          {year.holidays.map((h: any) => (
            <span className="tl-tag" key={h.date}>
              {h.date.slice(8)}.{h.date.slice(5, 7)}. {h.name}
            </span>
          ))}
        </div>
      )}
      <h4 style={{ margin: '14px 0 8px' }}>Custom holidays and special hours</h4>
      {s.holidays.map((h: any, i: number) => (
        <div className="tl-holi" key={i}>
          <Input value={h.date} onChange={(v) => set({ holidays: s.holidays.map((x: any, j: number) => (j === i ? { ...x, date: v } : x)) })} placeholder="MM-DD (every year) or YYYY-MM-DD (once)" aria-label="Date" />
          <Input value={h.name} onChange={(v) => set({ holidays: s.holidays.map((x: any, j: number) => (j === i ? { ...x, name: v } : x)) })} placeholder="Name, e.g. Office closure" aria-label="Name" />
          <Check checked={h.closed !== false} onChange={(on) => set({ holidays: s.holidays.map((x: any, j: number) => (j === i ? { ...x, closed: on, intervals: on ? [] : x.intervals?.length ? x.intervals : [{ from: '10:00', to: '14:00' }] } : x)) })} label="Closed" />
          <button className="icon-btn" aria-label="Remove entry" onClick={() => set({ holidays: s.holidays.filter((_: any, j: number) => j !== i) })}>
            ✕
          </button>
          {h.closed === false && (
            <span className="cr-line" style={{ gridColumn: '1 / -1' }}>
              <span className="muted">Special hours</span>
              <Input type="time" value={h.intervals?.[0]?.from ?? '10:00'} onChange={(v) => set({ holidays: s.holidays.map((x: any, j: number) => (j === i ? { ...x, intervals: [{ from: v, to: x.intervals?.[0]?.to ?? '14:00' }] } : x)) })} aria-label="Special hours from" />
              <span className="muted">to</span>
              <Input type="time" value={h.intervals?.[0]?.to ?? '14:00'} onChange={(v) => set({ holidays: s.holidays.map((x: any, j: number) => (j === i ? { ...x, intervals: [{ from: x.intervals?.[0]?.from ?? '10:00', to: v }] } : x)) })} aria-label="Special hours until" />
            </span>
          )}
        </div>
      ))}
      <button className="btn small secondary" onClick={() => set({ holidays: [...s.holidays, { date: '', name: '', closed: true, intervals: [] }] })}>
        ＋ Add date
      </button>
      <p className="muted small">“24-12” repeats every year; “2026-12-24” applies once. Custom entries take precedence over public holidays.</p>
    </Modal>
  );
}

function Schedules({ meta, reloadMeta }: { meta: Meta; reloadMeta: () => void }) {
  const list = useLoad(() => api.get<any[]>('/api/telephony/schedules'), []);
  const [edit, setEdit] = useState<any | 'new' | null>(null);
  if (!list.data) return <Spinner />;
  const reload = () => (void list.reload(), reloadMeta());
  return (
    <>
      <Panel
        title="Schedules"
        sub="Set business hours, breaks, public holidays, and custom hours. A phone menu can check the schedule and route calls accordingly."
        wide
        actions={
          <button className="btn" onClick={() => setEdit('new')} data-tour="sched-new">
            <Icon name="plus" size={14} /> New schedule
          </button>
        }
      >
        {list.data.length ? (
          <div className="cr-list">
            {list.data.map((s) => (
              <Item
                key={s.id}
                onClick={() => setEdit(s)}
                side={
                  <>
                    <Badge tone={s.state_now.state === 'open' ? 'green' : 'gray'}>{s.state_now.state === 'open' ? 'Open now' : s.state_now.reason || 'Closed now'}</Badge>
                    <button
                      className="icon-btn"
                      aria-label={`Delete ${s.name}`}
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (confirmAsk(`Delete schedule “${s.name}”?`) && (await act(() => api.del(`/api/telephony/schedules/${s.id}`), "Deleted"))) reload();
                      }}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </>
                }
              >
                <strong>{s.name}</strong>
                <div className="cr-sub">
                  {DAYS.filter(([k]) => s.hours[k]?.length)
                    .map(([k, l]) => `${l.slice(0, 2)} ${s.hours[k].map((x: any) => `${x.from}–${x.to}`).join(', ')}`)
                    .join(' · ') || 'Never open'}
                </div>
              </Item>
            ))}
          </div>
        ) : (
          <Empty>No schedules yet. Without a schedule, menus use the business hours in phone settings.</Empty>
        )}
      </Panel>
      {edit && <ScheduleDialog initial={edit === 'new' ? null : edit} meta={meta} onClose={() => setEdit(null)} onSaved={reload} />}
    </>
  );
}

// --- groups -------------------------------------------------------------------------------------------------------------------

function GroupDialog({ initial, onClose, onSaved }: { initial: any | null; onClose: () => void; onSaved: () => void }) {
  const gm = useLoad(() => api.get('/api/telephony/groups/meta'), []);
  const [g, setG] = useState<any>(() => (initial ? JSON.parse(JSON.stringify(initial)) : null));
  const [numText, setNumText] = useState('');
  const m = gm.data;
  if (!m) return <Modal title="Group" onClose={onClose}><Spinner /></Modal>;
  const cur = g ?? { ...m.default };
  const set = (p: any) => setG({ ...cur, ...p });
  const has = (type: string, id: string) => cur.members.some((x: any) => x.type === type && x.id === id);
  const toggleUser = (u: { id: string; name: string }, on: boolean) => set({ members: on ? [...cur.members, { type: 'user', id: u.id, name: u.name }] : cur.members.filter((x: any) => !(x.type === 'user' && x.id === u.id)) });
  const addNumbers = () => {
    const add = splitList(numText).filter((n) => !has('number', n)).map((n) => ({ type: 'number', id: n, name: n }));
    if (add.length) set({ members: [...cur.members, ...add] });
    setNumText('');
  };
  const move = (i: number, d: number) => {
    const list = [...cur.members];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    set({ members: list });
  };
  const save = async () => {
    const body = { name: cur.name, kind: cur.kind, strategy: cur.strategy, members: cur.members, ring_timeout: cur.ring_timeout, max_wait: cur.max_wait, hold_audio_id: cur.hold_audio_id, announce_position: cur.announce_position, welcome: cur.welcome, overflow: cur.overflow };
    const r = await act(() => (initial ? api.put(`/api/telephony/groups/${initial.id}`, body) : api.post('/api/telephony/groups', body)), "Saved");
    if (r) {
      onSaved();
      onClose();
    }
  };
  const o = cur.overflow;
  const queue = cur.kind === 'queue';
  const others = (m.users as any[]).length;
  return (
    <Modal
      title={initial ? `Group: ${initial.name}` : 'New call group or queue'}
      wide
      onClose={onClose}
      footer={
        <button className="btn" disabled={!cur.name.trim() || !cur.members.length} onClick={save}>
          Save
        </button>
      }
    >
      <div className="cr-form-row">
        <Field label="Name">
          <Input value={cur.name} onChange={(v) => set({ name: v })} maxLength={80} placeholder="e.g. Support" />
        </Field>
        <Field label="Type" hint={queue ? 'Callers wait with music until someone is available.' : 'Each member rings once, then overflow routing begins.'}>
          <Select value={cur.kind} onChange={(v) => set({ kind: v })} options={[['queue', 'Queue (callers wait)'], ['group', 'Call group (one round)']]} />
        </Field>
        <Field label="Call strategy">
          <Select value={cur.strategy} onChange={(v) => set({ strategy: v })} options={m.strategies.map((s: any) => [s.key, s.label])} />
        </Field>
      </div>
      <h4 style={{ margin: '4px 0 8px' }}>Members</h4>
      <p className="muted small">Team members ring in the browser phone only while available, not on vacation, and not on another call. Phone numbers always ring.</p>
      <div className="cr-lines" style={{ marginBottom: 10 }}>
        {m.users.map((u: any) => (
          <Check key={u.id} checked={has('user', u.id)} onChange={(on) => toggleUser(u, on)} label={u.name} />
        ))}
        {!others && <span className="muted small">No team members in this project yet.</span>}
      </div>
      <div className="cr-line">
        <div className="grow">
          <Input value={numText} onChange={setNumText} placeholder="Add phone number(s), e.g. +49151…" onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addNumbers())} aria-label="Phone numbers" />
        </div>
        <button className="btn secondary" onClick={addNumbers} disabled={!numText.trim()}>
          Add
        </button>
      </div>
      {cur.members.length > 0 && (
        <ol className="cr-lines" style={{ margin: '10px 0', paddingLeft: 22 }}>
          {cur.members.map((x: any, i: number) => (
            <li key={`${x.type}:${x.id}`}>
              <span className="cr-line">
                <span className="grow">
                  {x.name} <span className="muted small">{x.type === 'user' ? 'Browser phone' : "Number"}</span>
                </span>
                {cur.strategy !== 'simultaneous' && (
                  <>
                    <button className="icon-btn" aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0}>
                      ↑
                    </button>
                    <button className="icon-btn" aria-label="Move down" onClick={() => move(i, 1)} disabled={i === cur.members.length - 1}>
                      ↓
                    </button>
                  </>
                )}
                <button className="icon-btn" aria-label={`Remove ${x.name}`} onClick={() => set({ members: cur.members.filter((_: any, j: number) => j !== i) })}>
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ol>
      )}
      <div className="cr-form-row">
        <Field label="Ring duration per attempt (seconds)">
          <Input type="number" min={5} max={60} value={cur.ring_timeout} onChange={(v) => set({ ring_timeout: Number(v) })} />
        </Field>
        {queue && (
          <Field label="Maximum wait time (seconds)" hint="Overflow routing starts after this time.">
            <Input type="number" min={10} max={900} value={cur.max_wait} onChange={(v) => set({ max_wait: Number(v) })} />
          </Field>
        )}
      </div>
      {queue && (
        <>
          <div className="cr-form-row">
            <Field label="Hold music" hint="Upload your own music in the Audio tab.">
              <Select value={cur.hold_audio_id} onChange={(v) => set({ hold_audio_id: v })} placeholder="Built-in melody" options={m.hold_audio.map((a: any) => [a.id, `${a.name} (${a.duration_s} s)`])} />
            </Field>
            <Field label="Greeting before hold (optional)">
              <Input value={cur.welcome} onChange={(v) => set({ welcome: v })} maxLength={500} placeholder="All team members are on a call." />
            </Field>
          </div>
          <Check checked={cur.announce_position} onChange={(v) => set({ announce_position: v })} label="Announce queue position" />
        </>
      )}
      <h4 style={{ margin: '14px 0 8px' }}>{queue ? 'When the wait limit is reached or nobody is available' : 'When nobody answers'}</h4>
      <div className="cr-form-row">
        <Field label="Overflow destination">
          <Select value={o.kind} onChange={(v) => set({ overflow: { ...o, kind: v } })} options={m.overflows.map((x: any) => [x.key, x.label])} />
        </Field>
        {o.kind === 'number' && (
          <Field label="Number">
            <Input value={o.number} onChange={(v) => set({ overflow: { ...o, number: v } })} placeholder="+49…" />
          </Field>
        )}
        {o.kind === 'group' && (
          <GroupPick value={o.group_id} self={initial?.id} onChange={(v) => set({ overflow: { ...o, group_id: v } })} />
        )}
        {o.kind === 'voicemail' && (
          <Field label="Voicemail box name">
            <Input value={o.box} onChange={(v) => set({ overflow: { ...o, box: v } })} maxLength={60} />
          </Field>
        )}
      </div>
      {(o.kind === 'voicemail' || o.kind === 'hangup' || o.kind === 'number') && (
        <Field label="Ansage dazu (optional)">
          <Textarea value={o.say} onChange={(v) => set({ overflow: { ...o, say: v } })} rows={2} />
        </Field>
      )}
    </Modal>
  );
}

function GroupPick({ value, self, onChange }: { value: string; self?: string; onChange: (v: string) => void }) {
  const list = useLoad(() => api.get<any[]>('/api/telephony/groups'), []);
  return (
    <Field label="Group">
      <Select value={value} onChange={onChange} placeholder="— select —" options={(list.data ?? []).filter((x) => x.id !== self).map((x) => [x.id, x.name])} />
    </Field>
  );
}

function GroupStats({ id }: { id: string }) {
  const st = useLoad(() => api.get(`/api/telephony/groups/${id}/stats?days=30`), [id]);
  if (!st.data) return <Spinner />;
  const s = st.data;
  return (
    <SortableGrid id="calls-routing.stats" className="stats" style={{ marginTop: 10 }}>
      <Stat label="Calls (30 days)" value={s.offered} sub={`${s.answered} answered`} />
      <Stat label="Callers who hung up while waiting" value={s.abandoned} sub={s.overflowed ? `${s.overflowed} overflowed` : undefined} />
      <Stat label="Wait time" value={dur(s.avg_wait)} sub={`longest ${dur(s.max_wait)}`} />
      <Stat label="Answered within 20s" value={pct(s.service_level)} sub={s.by_member.length ? s.by_member.map((m: any) => `${m.name} ${m.answered}`).join(' · ') : undefined} />
    </SortableGrid>
  );
}

function Groups({ reloadMeta }: { reloadMeta: () => void }) {
  const list = useLoad(() => api.get<any[]>('/api/telephony/groups'), []);
  const [edit, setEdit] = useState<any | 'new' | null>(null);
  const [stats, setStats] = useState('');
  if (!list.data) return <Spinner />;
  const reload = () => (void list.reload(), reloadMeta());
  return (
    <>
      <Panel
        title="Call groups and queues"
        sub="Route each call to multiple people or numbers at once, in sequence, or by round robin. Callers in a queue hear music and their position until someone is available."
        wide
        actions={
          <button className="btn" onClick={() => setEdit('new')} data-tour="group-new">
            <Icon name="plus" size={14} /> New group
          </button>
        }
      >
        {list.data.length ? (
          <div className="cr-list">
            {list.data.map((g) => (
              <div key={g.id}>
                <Item
                  onClick={() => setEdit(g)}
                  side={
                    <>
                      {g.waiting > 0 && <Badge tone="yellow">{g.waiting} waiting</Badge>}
                      <button className="btn small secondary" onClick={(e) => (e.stopPropagation(), setStats(stats === g.id ? '' : g.id))}>
                        <Icon name="gauge" size={14} /> Numbers
                      </button>
                      <button
                        className="icon-btn"
                        aria-label={`Delete ${g.name}`}
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (confirmAsk(`Delete “${g.name}”?`) && (await act(() => api.del(`/api/telephony/groups/${g.id}`), "Deleted"))) reload();
                        }}
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    </>
                  }
                >
                  <strong>{g.name}</strong> <Badge tone={g.kind === 'queue' ? 'blue' : 'gray'}>{g.kind === 'queue' ? 'Queue' : 'Call group'}</Badge>
                  <div className="cr-sub">
                    {g.members.length} member{g.members.length === 1 ? '' : 's'} · {g.members.map((m: any) => m.name).join(', ')}
                    {g.numbers.length > 0 && ` · Numbers ${g.numbers.map((n: any) => n.number).join(', ')}`}
                  </div>
                </Item>
                {stats === g.id && <GroupStats id={g.id} />}
              </div>
            ))}
          </div>
        ) : (
          <Empty>No groups yet. Create a team to answer calls together.</Empty>
        )}
      </Panel>
      {edit && <GroupDialog initial={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={reload} />}
    </>
  );
}

// --- audio --------------------------------------------------------------------------------------------------------------------

const KIND: Record<string, string> = { greeting: "Announcement", hold: 'Hold music', drop: 'Voicemail drop' };

function Audio({ reloadMeta }: { reloadMeta: () => void }) {
  const list = useLoad(() => api.get('/api/telephony/audio'), []);
  const file = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState('greeting');
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  if (!list.data) return <Spinner />;
  const reload = () => (void list.reload(), reloadMeta());
  const upload = async () => {
    const f = file.current?.files?.[0];
    if (!f) return toast('Choose an MP3 or WAV file.');
    setBusy(true);
    const r = await act(() => uploadRaw(`/api/telephony/audio?kind=${kind}&name=${encodeURIComponent(name.trim() || f.name.replace(/\.[^.]+$/, ''))}`, f), 'Uploaded');
    setBusy(false);
    if (r) {
      if (file.current) file.current.value = '';
      setName('');
      reload();
    }
  };
  const speak = async () => {
    setBusy(true);
    const r = await act(() => api.post('/api/telephony/audio', { kind, name: name.trim() || text.slice(0, 40), text }), 'Recording created');
    setBusy(false);
    if (r) {
      setText('');
      setName('');
      reload();
    }
  };
  return (
    <div className="cr-panels two">
      <Panel title="New audio file" sub="Twilio plays MP3 and WAV files. Use announcements for menus, music for queues, and voicemail drops for the Power Dialer." tour="audio-new">
        <Field label="Type">
          <Select value={kind} onChange={setKind} options={Object.entries(KIND)} />
        </Field>
        <Field label="Name">
          <Input value={name} onChange={setName} maxLength={80} placeholder="e.g. Main number greeting" />
        </Field>
        <Field label="Upload file (MP3 or WAV)">
          <input ref={file} type="file" accept="audio/mpeg,audio/wav,audio/x-wav,.mp3,.wav" />
        </Field>
        <button className="btn" disabled={busy} onClick={upload}>
          <Icon name="upload" size={14} /> Upload
        </button>
        <hr />
        <Field label="Create a recording from text" hint="Uses the voice selected in speech settings. The audio file is saved permanently.">
          <Textarea value={text} onChange={setText} rows={3} maxLength={1500} />
        </Field>
        <button className="btn secondary" disabled={busy || !text.trim()} onClick={speak}>
          <Icon name="audio" size={14} /> Generate recording
        </button>
      </Panel>
      <Panel title="Your files" sub={list.data.default_hold ? 'Queues play a built-in melody when no custom hold music is set.' : undefined} wide>
        {list.data.audio.length ? (
          <div className="cr-list">
            {list.data.audio.map((a: any) => (
              <Item
                key={a.id}
                side={
                  <button
                    className="icon-btn"
                    aria-label={`Delete ${a.name}`}
                    onClick={async () => confirmAsk(`Delete “${a.name}”?`) && (await act(() => api.del(`/api/telephony/audio/${a.id}`), "Deleted")) && reload()}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                }
              >
                <strong>{a.name}</strong> <Badge>{KIND[a.kind] ?? a.kind}</Badge> <span className="muted small">{a.duration_s} s</span>
                <audio controls preload="none" src={a.url} style={{ display: 'block', width: '100%', maxWidth: 380, marginTop: 6 }} />
                {a.text && <div className="cr-sub">„{a.text.slice(0, 140)}“</div>}
              </Item>
            ))}
          </div>
        ) : (
          <Empty>No custom audio files yet.</Empty>
        )}
      </Panel>
    </div>
  );
}

export function CallsRouting({ tab, meta, reloadMeta }: { tab: 'schedules' | 'groups' | 'audio'; meta: Meta; reloadMeta: () => void }) {
  return (
    <>
      {tab === 'schedules' && <Schedules meta={meta} reloadMeta={reloadMeta} />}
      {tab === 'groups' && <Groups reloadMeta={reloadMeta} />}
      {tab === 'audio' && <Audio reloadMeta={reloadMeta} />}
      <Callout>
        Configure which menu, group, or person each number routes to under <strong>Calls → Numbers</strong>.
      </Callout>
    </>
  );
}
