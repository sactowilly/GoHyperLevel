import { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons';
import { api, dt } from '../api';
import { Badge, Check, Empty, Field, Input, Link, Modal, Select, Spinner, Stat, TagInput, Textarea, act, confirmAsk, navigate, toast, useLoad } from '../ui';
import { Callout, Item, Panel } from './CreatorKit';
import { Tl, dur, pct, uploadRaw, useCanSettings } from './CallsKit';
import { Scores, ScorecardsDialog } from './CallsScorecards';
import { SortableGrid } from '../sortable/Sortable';

/**
 * "Gespräche": the analysis of calls and uploaded meeting recordings – transcript (per speaker when the recording has two channels),
 * summary, action items that become tasks, topics, sentiment, talk-time ratio and filler words – plus scorecards. The summary lands in the
 * contact's timeline. Audio goes to the speech provider you chose, which is why the analysis of every call is off until you switch it on.
 * Docs: docs/telephony.md.
 */

const SOURCE: Record<string, string> = { call: "Call", upload: 'Recording', text: "Transcript" };
const RUNNING = ['queued', 'transcribing', 'analyzing'];
const STATUS_TEXT: Record<string, string> = { queued: 'Queued', transcribing: 'Transcribing …', analyzing: 'Analyzing …', failed: 'Failed' };
const TONE: Record<string, 'green' | 'red' | 'gray' | 'yellow'> = { positiv: 'green', negativ: 'red', neutral: 'gray', gemischt: 'yellow' };
const SENTIMENT_TEXT: Record<string, string> = { positiv: 'Positive', negativ: 'Negative', neutral: 'Neutral', gemischt: 'Mixed' };
const SPEAKER: Record<string, string> = { agent: 'Agent', customer: 'Customer' };

const sentimentBadge = (s: any) => (s?.overall ? <Badge tone={TONE[s.overall] ?? 'gray'}>{SENTIMENT_TEXT[s.overall] ?? s.overall}</Badge> : null);

// --- settings ---------------------------------------------------------------------------------------------------------------------

function SettingsDialog({ onClose }: { onClose: () => void }) {
  const data = useLoad(() => api.get('/api/call-intel/settings'), []);
  const [s, setS] = useState<any>(null);
  useEffect(() => {
    if (data.data && !s) setS({ ...data.data.settings });
  }, [data.data]);
  if (!data.data || !s) return <Modal title="Call analysis settings" onClose={onClose}><Spinner /></Modal>;
  const d = data.data;
  const set = (p: any) => setS({ ...s, ...p });
  const save = async () => {
    if (await act(() => api.put('/api/call-intel/settings', s), "Saved")) onClose();
  };
  return (
    <Modal
      title="Call analysis settings"
      wide
      onClose={onClose}
      footer={
        <button className="btn" onClick={save}>
          Save
        </button>
      }
    >
      {!d.stt_ready && <Callout tone="warn">Speech-to-text is not configured. Add a speech connection under Settings → AI connections.</Callout>}
      {d.ai_problem && <Callout tone="warn">The AI assistant is required for summaries and action items: {d.ai_problem} Without it, analysis is limited to talk time, filler words, and keywords.</Callout>}
      <Check checked={s.auto_calls} onChange={(v) => set({ auto_calls: v })} label="Analyze every recorded conversation automatically" tour="intel-auto" />
      <p className="muted small" style={{ margin: '0 0 12px 32px' }}>
        Recordings are sent to your speech provider. Enable this only when recording is lawful (phone notice and consent) and the provider is covered by your privacy notice and data processing agreement. You can also analyze conversations individually.
      </p>
      <div className="cr-form-row">
        <Field label="Skip recordings shorter than (seconds)">
          <Input type="number" min={5} max={3600} value={s.min_seconds} onChange={(v) => set({ min_seconds: Number(v) })} />
        </Field>
        <Field label="Conversation language">
          <Input value={s.language} onChange={(v) => set({ language: v })} maxLength={5} placeholder="en" />
        </Field>
        <Field label="Keep analysis for (days; 0 = forever)">
          <Input type="number" min={0} max={3650} value={s.retention_days} onChange={(v) => set({ retention_days: Number(v) })} />
        </Field>
      </div>
      {d.stt_connections.length > 1 && (
        <Field label="Sprachanbieter">
          <Select value={s.stt_connection_id} onChange={(v) => set({ stt_connection_id: v })} placeholder="Default" options={d.stt_connections.map((c: any) => [c.id, `${c.label} (${c.provider})`])} />
        </Field>
      )}
      <Check checked={s.ai} onChange={(v) => set({ ai: v })} label="Use AI to summarize and find action items, topics, and objections" />
      <Check checked={s.timeline} onChange={(v) => set({ timeline: v })} label="Add the summary to the contact timeline" />
      <Check checked={s.auto_tasks} onChange={(v) => set({ auto_tasks: v })} label="Create tasks assigned to your team automatically" />
      <Check checked={s.channel_swap} onChange={(v) => set({ channel_swap: v })} label="Swap agent and customer (if the audio channels are reversed)" />
      <Field label="Default scorecard" hint="AI suggests a score for each criterion after every analysis.">
        <Select value={s.default_scorecard_id} onChange={(v) => set({ default_scorecard_id: v })} placeholder="None" options={d.scorecards.map((c: any) => [c.id, c.name])} />
      </Field>
      <Field label="Custom filler words" hint="Added to the built-in list (um, uh, like, you know …).">
        <TagInput value={s.fillers} onChange={(v) => set({ fillers: v })} placeholder="Word + Enter" />
      </Field>
      <Field label="Names and technical terms" hint="Helps speech recognition spell names such as product names correctly.">
        <Input value={s.glossary} onChange={(v) => set({ glossary: v })} maxLength={500} />
      </Field>
    </Modal>
  );
}

// --- upload ----------------------------------------------------------------------------------------------------------------------------

function UploadDialog({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState('audio');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    let r: any;
    if (mode === 'audio') {
      const f = file.current?.files?.[0];
      if (!f) {
        setBusy(false);
        return toast('Choose an audio file.');
      }
      r = await act(() => uploadRaw(`/api/call-intel/upload?title=${encodeURIComponent(title)}&consent=${consent ? '1' : '0'}`, f), 'Analyzing …');
    } else r = await act(() => api.post('/api/call-intel/text', { title, transcript: text }), 'Analyzing …');
    setBusy(false);
    if (r) {
      onDone(r.id);
      onClose();
    }
  };
  return (
    <Modal
      title="Analyze a conversation"
      onClose={onClose}
      footer={
        <button className="btn" disabled={busy || (mode === 'audio' ? !consent : text.trim().length < 20)} onClick={send}>
          {busy ? "Uploading …" : 'Analyze'}
        </button>
      }
    >
      <Field label="What do you have?">
        <Select value={mode} onChange={setMode} options={[['audio', 'A recording (MP3, WAV, M4A, WebM …)'], ['text', 'An existing transcript (Teams, Zoom, Meet)']]} />
      </Field>
      <Field label="Title (optional)">
        <Input value={title} onChange={setTitle} maxLength={120} placeholder="e.g. Intro call with Acme Inc." />
      </Field>
      {mode === 'audio' ? (
        <>
          <Field label="Recording" hint="Separate audio channels for each speaker (for example, from a conference recording) let us measure talk time.">
            <input ref={file} type="file" accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg,.flac,.aac" />
          </Field>
          <Check checked={consent} onChange={setConsent} label="Everyone was informed about the recording and gave consent (German Criminal Code § 201; GDPR)." />
          <p className="muted small">The recording is sent to your speech provider for transcription, then deleted. The transcript is retained.</p>
        </>
      ) : (
        <Field label="Transcript">
          <Textarea value={text} onChange={setText} rows={10} placeholder="Sprecher: Text …" />
        </Field>
      )}
    </Modal>
  );
}

// --- one conversation -----------------------------------------------------------------------------------------------------------------

function Detail({ id, onClose, ready }: { id: string; onClose: () => void; ready: boolean }) {
  const data = useLoad(() => api.get(`/api/call-intel/${id}`), [id]);
  const d = data.data;
  const running = !!d && RUNNING.includes(d.status);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => void data.reload(), 4000);
    return () => clearInterval(t);
  }, [running, id]);
  if (!d) {
    return (
      <Modal title="Conversation" wide onClose={onClose}>
        {data.error ? <p className="cr-err">{data.error}</p> : <Spinner />}
      </Modal>
    );
  }
  const m = d.metrics ?? {};
  const task = async (i: number) => {
    const r = await act(() => api.post(`/api/call-intel/${id}/action-items/${i}/task`), "Task created");
    if (r) data.setData({ ...d, action_items: r.items });
  };
  const done = async (i: number, on: boolean) => {
    const r = await act(() => api.patch(`/api/call-intel/${id}/action-items/${i}`, { done: on }));
    if (r) data.setData({ ...d, action_items: r.items });
  };
  return (
    <Modal title={d.title || "Conversation"} wide onClose={onClose}>
      <div className="cr-line" style={{ marginBottom: 10 }}>
        <Badge tone="blue">{SOURCE[d.source] ?? d.source}</Badge>
        {d.contact_id && (
          <Link to={`contacts/${d.contact_id}`} className="btn small secondary">
            {d.contact_name || "Contact"}
          </Link>
        )}
        {d.user_name && <span className="muted small">{d.user_name}</span>}
        <span className="muted small">
          {dt(d.created_at)}
          {d.duration_s ? ` · ${dur(d.duration_s)}` : ''}
        </span>
        {sentimentBadge(d.sentiment)}
        {d.separated && <Badge>Separate speaker tracks</Badge>}
      </div>
      {running && (
        <p>
          <Spinner /> {STATUS_TEXT[d.status]}
        </p>
      )}
      {d.status === 'failed' && (
        <Callout tone="bad">
          <p>{d.error || 'The analysis failed.'}</p>
          <button
            className="btn small"
            onClick={async () => {
              if (await act(() => api.post(`/api/call-intel/${id}/retry`), 'Retry started')) void data.reload();
            }}
          >
            Try again
          </button>
        </Callout>
      )}
      {d.ai_error && d.status === 'done' && (
        <Callout tone="warn">
          AI could not create a summary ({d.ai_error}). Talk time, filler words, and keywords were still counted.{' '}
          <button className="btn small secondary" onClick={async () => (await act(() => api.post(`/api/call-intel/${id}/retry`), 'Retry started')) && data.reload()}>
            Try again
          </button>
        </Callout>
      )}
      {d.status === 'done' && (
        <div className="cr-panels two">
          <Panel title="Summary" tour="intel-summary">
            {d.summary ? <p style={{ marginTop: 0 }}>{d.summary}</p> : <p className="muted">No summary is available because the AI could not be reached.</p>}
            {d.next_step && (
              <p>
                <strong>Next step:</strong> {d.next_step}
              </p>
            )}
            {d.topics.length > 0 && (
              <div className="tl-tags">
                {d.topics.map((t: string) => (
                  <span className="tl-tag" key={t}>
                    {t}
                  </span>
                ))}
              </div>
            )}
            {d.objections.length > 0 && (
              <>
                <h4 style={{ margin: '8px 0 6px' }}>Objections</h4>
                <div className="tl-tags">
                  {d.objections.map((t: string) => (
                    <span className="tl-tag bad" key={t}>
                      {t}
                    </span>
                  ))}
                </div>
              </>
            )}
          </Panel>
          <Panel title="Numbers" tour="intel-metrics">
            {m.talk ? (
              <>
                <div className="tl-talk" role="img" aria-label={`Talk time: agent ${m.talk.agent_pct} percent`}>
                  <i className="a" style={{ width: `${m.talk.agent_pct}%` }} />
                  <i className="b" style={{ width: `${m.talk.customer_pct}%` }} />
                </div>
                <div className="tl-legend">
                  <span>
                    Agent <b>{m.talk.agent_pct} %</b>
                  </span>
                  <span>
                    Customer <b>{m.talk.customer_pct} %</b>
                  </span>
                  <span>
                    Longest monologue <b>{dur(m.talk.longest_agent_s)}</b> / <b>{dur(m.talk.longest_customer_s)}</b>
                  </span>
                  <span>
                    Speaker changes <b>{m.talk.turns}</b>
                  </span>
                </div>
              </>
            ) : (
              <p className="muted small">Talk time can only be measured when the recording has a separate audio track for each speaker. Recorded calls include them.</p>
            )}
            <SortableGrid id="calls-intel.stats" className="stats" style={{ marginTop: 12 }}>
              <Stat label="words" value={m.words?.total ?? 0} sub={m.words?.agent !== undefined ? `${m.words.agent} / ${m.words.customer}` : undefined} />
              <Stat label="Questions" value={m.questions?.total ?? 0} sub={m.questions?.agent !== undefined ? `${m.questions.agent} / ${m.questions.customer}` : undefined} />
              <Stat label="Filler words per 100 words" value={m.fillers?.per_100 ?? 0} sub={m.fillers?.agent ? `Agent ${m.fillers.agent.per_100}` : undefined} />
              {m.wpm && <Stat label="Words per minute" value={m.wpm.agent} sub={`Customer ${m.wpm.customer}`} />}
            </SortableGrid>
            {m.fillers?.by && Object.keys(m.fillers.by).length > 0 && (
              <div className="tl-tags" style={{ marginTop: 8 }}>
                {Object.entries(m.fillers.by as Record<string, number>)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 8)
                  .map(([w, n]) => (
                    <span className="tl-tag" key={w}>
                      {w} × {n}
                    </span>
                  ))}
              </div>
            )}
            {d.sentiment?.score !== undefined && (
              <p className="muted small">
                Sentiment: {SENTIMENT_TEXT[d.sentiment.overall] ?? d.sentiment.overall} ({d.sentiment.score > 0 ? '+' : ''}
                {Math.round(d.sentiment.score * 100) / 100}){d.sentiment.customer ? ` · Customer ${d.sentiment.customer}` : ''}
                {d.sentiment.agent ? ` · Agent ${d.sentiment.agent}` : ''}
              </p>
            )}
          </Panel>
          <Panel title="Action items" wide tour="intel-actions">
            {d.action_items.length ? (
              d.action_items.map((a: any, i: number) => (
                <div className="tl-action" key={i}>
                  <Check checked={a.done} onChange={(on) => done(i, on)} label="" />
                  <span className="grow" style={a.done ? { textDecoration: 'line-through' } : undefined}>
                    {a.title} <span className="muted small">· {a.owner === 'agent' ? 'our team' : a.owner === 'customer' ? 'Customer' : 'Other'}{a.due ? ` · due ${a.due.slice(5, 7)}/${a.due.slice(8)}.` : ''}</span>
                  </span>
                  {a.task_id ? (
                    <Badge tone="green">Added as a task</Badge>
                  ) : (
                    <button className="btn small secondary" onClick={() => task(i)}>
                      <Icon name="todo" size={14} /> Create task
                    </button>
                  )}
                </div>
              ))
            ) : (
              <p className="muted">No action items found.</p>
            )}
          </Panel>
          <Panel title="Scorecard" wide sub="AI suggests a rating for each criterion, then a manager reviews it." tour="intel-scores">
            <Scores intelId={id} ready={ready} />
          </Panel>
          <Panel title="Transcript" wide>
            {d.utterances?.length ? (
              <div className="tl-transcript">
                {d.utterances.map((u: any, i: number) => (
                  <div key={i}>
                    <strong>{SPEAKER[u.speaker] ?? u.speaker}:</strong> {u.text}
                  </div>
                ))}
              </div>
            ) : (
              <div className="tl-transcript">{d.transcript || 'No transcript.'}</div>
            )}
            {d.consent_note && <p className="muted small">{d.consent_note}</p>}
          </Panel>
        </div>
      )}
      <div className="actions" style={{ marginTop: 12 }}>
        {d.call_id && (
          <button className="btn secondary" onClick={() => navigate('calls')}>
            Back to calls
          </button>
        )}
        <button
          className="btn danger"
          onClick={async () => {
            if (confirmAsk('Delete this analysis and its transcript?') && (await act(() => api.del(`/api/call-intel/${id}`), "Deleted"))) onClose();
          }}
        >
          <Icon name="trash" size={14} /> Delete
        </button>
      </div>
    </Modal>
  );
}

// --- the page -----------------------------------------------------------------------------------------------------------------------------

export function CallsIntel({ open }: { open?: string }) {
  const can = useCanSettings();
  const [q, setQ] = useState('');
  const [sentiment, setSentiment] = useState('');
  const [source, setSource] = useState('');
  const list = useLoad(() => api.get(`/api/call-intel?${new URLSearchParams({ ...(q ? { q } : {}), ...(sentiment ? { sentiment } : {}), ...(source ? { source } : {}) })}`), [q, sentiment, source]);
  const stats = useLoad(() => api.get('/api/call-intel/stats?days=30'), []);
  const settings = useLoad(() => api.get('/api/call-intel/settings'), []);
  const [upload, setUpload] = useState(false);
  const [prefs, setPrefs] = useState(false);
  const [cards, setCards] = useState(false);
  const running = (list.data?.open ?? 0) > 0;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => (void list.reload(), void stats.reload()), 6000);
    return () => clearInterval(t);
  }, [running, q, sentiment, source]);
  const st = stats.data;
  const ready = !!settings.data && !settings.data.ai_problem;
  const show = (id: string) => navigate(`calls/intel/${id}`);
  return (
    <Tl name="intel">
      {settings.data && !settings.data.stt_ready && (
        <Callout tone="warn">
          Speech-to-text is not configured. Add a speech provider under AI connections to analyze calls and recordings.
        </Callout>
      )}
      {st && (
        <SortableGrid id="intel-stats" className="stats" style={{ marginBottom: 14 }} data-tour="intel-stats">
          <Stat label="Analyzed (30 days)" value={st.analysed} sub={st.open ? `${st.open} in progress` : st.failed ? `${st.failed} failed` : undefined} />
          <Stat label="Agent talk time" value={st.avg_agent_talk_pct === null ? '–' : `${Math.round(st.avg_agent_talk_pct)} %`} sub="Target: under 50%" />
          <Stat label="Filler words per 100 words" value={st.avg_fillers_per_100 ?? '–'} />
          <Stat label="Sentiment" value={Object.entries(st.sentiment as Record<string, number>).map(([k, n]) => `${n} ${SENTIMENT_TEXT[k] ?? k}`).join(' · ') || '–'} />
        </SortableGrid>
      )}
      <div className="tl-bar">
        <div className="grow" data-tour="intel-search">
          <Input value={q} onChange={setQ} placeholder="Search titles, summaries, transcripts …" aria-label="Search" />
        </div>
        <Select value={sentiment} onChange={setSentiment} placeholder="Any sentiment" options={['positiv', 'neutral', 'negativ', 'gemischt'].map((v) => [v, SENTIMENT_TEXT[v]])} />
        <Select value={source} onChange={setSource} placeholder="Any source" options={Object.entries(SOURCE)} />
        <button className="btn" onClick={() => setUpload(true)} data-tour="intel-upload">
          <Icon name="upload" size={14} /> Recording or transcript
        </button>
        <button className="btn secondary" onClick={() => setCards(true)} data-tour="intel-cards">
          <Icon name="award" size={14} /> Scorecards
        </button>
        {can && (
          <button className="btn secondary" onClick={() => setPrefs(true)}>
            <Icon name="settings" size={14} /> Settings
          </button>
        )}
      </div>
      {!list.data ? (
        <Spinner />
      ) : list.data.items.length ? (
        <div className="cr-list" data-tour="intel-list">
          {list.data.items.map((r: any) => (
            <Item
              key={r.id}
              onClick={() => show(r.id)}
              side={
                <>
                  {RUNNING.includes(r.status) || r.status === 'failed' ? <Badge tone={r.status === 'failed' ? 'red' : 'blue'}>{STATUS_TEXT[r.status]}</Badge> : sentimentBadge(r.sentiment)}
                  <Badge>{SOURCE[r.source] ?? r.source}</Badge>
                </>
              }
            >
              <strong>{r.title || (r.source === 'call' ? 'Telefonat' : "Conversation")}</strong>{' '}
              <span className="muted small">
                {r.contact_name && `${r.contact_name} · `}
                {dt(r.created_at)}
                {r.duration_s ? ` · ${dur(r.duration_s)}` : ''}
              </span>
              {r.summary && <div className="cr-sub">{r.summary.slice(0, 220)}</div>}
              {r.metrics?.talk && (
                <div className="cr-sub">
                  Agent talk time {pct(r.metrics.talk.agent_pct)}
                  {r.topics.length > 0 && ` · ${r.topics.slice(0, 3).join(', ')}`}
                </div>
              )}
            </Item>
          ))}
        </div>
      ) : (
        <Empty>Nothing analyzed yet. Analyze recorded calls from the call list with ✨, or upload meeting recordings and transcripts above.</Empty>
      )}
      {st?.agents?.length > 0 && (
        <div style={{ marginTop: 18 }}>
          <Panel title="By person (30 days)" sub="For coaching, not ranking: talk time, filler words, sentiment, and average scorecard rating." wide>
            <table className="tl-report">
              <thead>
                <tr>
                  <th>Person</th>
                  <th className="n">Conversations</th>
                  <th className="n">Talk time</th>
                  <th className="n">Filler words / 100</th>
                  <th className="n">Scorecard</th>
                </tr>
              </thead>
              <tbody>
                {st.agents.map((a: any) => (
                  <tr key={a.user_id ?? 'x'}>
                    <td>{a.name}</td>
                    <td className="n">{a.calls}</td>
                    <td className="n">{pct(a.avg_agent_talk_pct)}</td>
                    <td className="n">{a.avg_fillers_per_100 ?? '–'}</td>
                    <td className="n">{a.avg_score === null ? '–' : Math.round(a.avg_score)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {st.topics.length > 0 && (
              <div className="tl-tags" style={{ marginTop: 12 }}>
                {st.topics.map((t: any) => (
                  <span className="tl-tag" key={t.topic}>
                    {t.topic} × {t.n}
                  </span>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}
      {open && <Detail id={open} ready={ready} onClose={() => (navigate('calls/intel'), void list.reload())} />}
      {upload && <UploadDialog onClose={() => setUpload(false)} onDone={(id) => (void list.reload(), show(id))} />}
      {prefs && <SettingsDialog onClose={() => (setPrefs(false), void settings.reload())} />}
      {cards && <ScorecardsDialog onClose={() => setCards(false)} />}
    </Tl>
  );
}
