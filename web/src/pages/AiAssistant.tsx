import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../icons';
import { api, currentLocation, dt } from '../api';
import { Badge, Check, Empty, Field, Input, Link, MergeHint, Select, Spinner, Stat, TagInput, Tabs, Textarea, act, confirmAsk, toast, useLoad } from '../ui';
import { AiProviderCard } from './AiProvider';
import { SignupLink } from '../referrals';
import { MoreFields } from '../areas/fields';
import { lazyPages } from '../lazy';
import { SortableGrid } from '../sortable/Sortable';
// "Termin buchen" of the chat bot – a part of the calendar view's chunk (docs/booking.md#ai-books-appointments).
const { AiBookingSettings } = lazyPages(() => import('./AiBookingSettings'), 'AiBookingSettings');

/** KI-Assistent: settings tab, inbox helpers (suggest button, side panel) and the workflow step. */

const DAYS: [string, string][] = [
  ['mon', "Monday"],
  ['tue', "Tuesday"],
  ['wed', "Wednesday"],
  ['thu', "Thursday"],
  ['fri', "Friday"],
  ['sat', "Saturday"],
  ['sun', "Sunday"],
];
const MODES: [string, string][] = [
  ['off', 'Off — suggestions for the team only'],
  ['after_hours', 'Reply outside business hours'],
  ['always', 'Always reply'],
];
const STATUS: Record<string, [string, 'green' | 'red' | 'yellow']> = { ok: ['ok', 'green'], error: ["Error", 'red'], blocked: ['Limit', 'yellow'] };

const usd = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: v > 0 && v < 0.1 ? 4 : 2 }).format(v || 0);
const n = (v: number) => new Intl.NumberFormat('en-US').format(v || 0);

export const isBotMessage = (m: any) => typeof m?.source === 'string' && m.source.startsWith('KI-');

/** Shared, briefly cached: is the assistant on for this sub-account? */
let statusCache: { at: number; loc: string; p: Promise<any> } | null = null;
function useAiStatus() {
  const loc = currentLocation();
  return useLoad(() => {
    if (!statusCache || statusCache.loc !== loc || Date.now() - statusCache.at > 60_000) statusCache = { at: Date.now(), loc, p: api.get('/api/ai/status').catch(() => ({ enabled: false })) };
    return statusCache.p;
  }, [loc]);
}

// --- settings ------------------------------------------------------------------------------

export function AiSettings() {
  const info = useLoad(() => api.get<any>('/api/ai/settings'), []);
  const [s, setS] = useState<any>();
  const [key, setKey] = useState('');
  const [editKey, setEditKey] = useState(false);
  const [tab, setTab] = useState('setup');
  const [picked, setPicked] = useState<string | null>(null);
  const providerDraft = useRef<Record<string, string> | null>(null);
  const [providerVersion, setProviderVersion] = useState(0);
  useEffect(() => setS(info.data?.settings), [info.data]);
  if (!s || !info.data) return info.error ? <Empty>{info.error}</Empty> : <Spinner />;
  const d = info.data;
  // OpenAI chosen (modules/ai-providers.ts): the Anthropic key and model fields step aside.
  const savedOpenai = d.provider?.id === 'openai';
  const openai = (picked ?? d.provider?.id) === 'openai';
  const set = (p: any) => setS({ ...s, ...p });
  const save = async (extra: any = {}) => {
    // An unsaved provider choice (and OpenAI key/model) is saved first, so „einschalten“ checks the right key.
    if (providerDraft.current) {
      const ok = await act(() => api.put('/api/ai/provider', providerDraft.current));
      if (!ok) return;
      providerDraft.current = null;
      setProviderVersion((v) => v + 1);
    }
    const r = await act(() => api.put('/api/ai/settings', { ...s, ...(key.trim() ? { api_key: key.trim() } : {}), ...extra }), "Saved");
    if (r) {
      info.setData(r);
      setKey('');
      setEditKey(false);
      statusCache = null;
    }
  };
  const saveBtn = (
    <p>
      <button className="btn" onClick={() => save()}>
        Save
      </button>
    </p>
  );
  return (
    <div style={{ maxWidth: 860 }}>
      <div className="card ai-status" data-tour="ai-status">
        <Icon name="ai" size={20} />
        <div className="grow">
          <strong>AI assistant {d.settings.enabled ? <Badge tone="green">on</Badge> : <Badge>off</Badge>}</strong>
          <div className="muted small">
            {d.settings.enabled
              ? `${savedOpenai ? `OpenAI · ${d.provider.model}` : (d.models.find((m: any) => m.id === d.settings.model)?.label ?? d.settings.model)} · Live chat bot: ${MODES.find(([k]) => k === d.settings.bot_mode)?.[1]}${d.settings.bot_mode !== 'off' ? (d.bot_active_now ? ' (replying now)' : ' (currently quiet)') : ''}`
              : `Suggestions, summaries, and a chat bot with ${savedOpenai ? 'OpenAI (GPT)' : 'Claude'} — using your own ${savedOpenai ? 'OpenAI' : 'Anthropic'} API key.`}
          </div>
        </div>
        <div className="ai-usage-mini">
          <div className="small muted">
            This month: {usd(d.usage.cost_usd)} of {usd(d.usage.limit_usd)}
          </div>
          <div className="bar">
            <div style={{ width: `${Math.min(100, (d.usage.cost_usd / d.usage.limit_usd) * 100)}%` }} />
          </div>
        </div>
      </div>
      <Tabs
        tabs={[
          ['setup', 'Setup'],
          ['knowledge', "Knowledge"],
          ['bot', 'Live-Chat-Bot'],
          ['usage', 'Usage & limits'],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'setup' && (
        <div className="card">
          <AiProviderCard onChange={() => info.reload()} onPick={setPicked} onDraft={(b) => (providerDraft.current = b)} version={providerVersion} />
          {!openai && (
          <>
          <Field
            tour="ai-key"
            label="Anthropic API key"
            hint={
              <>
                Find it in the <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer">Anthropic Console</a> under “API Keys.” It is stored encrypted and will not be shown again. Charges go to your Anthropic account. <SignupLink id="anthropic" />
              </>
            }
          >
            {d.key_set && !editKey ? (
              <div className="row" style={{ alignItems: 'center' }}>
                <Badge tone="green">Saved {d.key_hint}</Badge>
                <button className="btn small secondary" onClick={() => setEditKey(true)}>
                  Replace
                </button>
                <button className="btn small secondary" onClick={() => confirmAsk('Remove this API key? The assistant will be turned off.') && save({ api_key: null, enabled: false })}>
                  Remove
                </button>
              </div>
            ) : (
              <Input type="password" autoComplete="off" value={key} onChange={setKey} placeholder={d.key_source === 'server' ? 'Leave blank to use the server key' : 'sk-ant-…'} />
            )}
          </Field>
          {d.key_source === 'server' && !d.key_set && <p className="muted small">Using the key from the server environment (PGHL_ANTHROPIC_API_KEY).</p>}
          <p>
            <button
              className="btn secondary"
              disabled={!key.trim() && !d.key_set && d.key_source !== 'server'}
              onClick={async () => {
                const r = await act(() => api.post('/api/ai/test', { api_key: key.trim() || undefined, model: s.model }));
                if (r) toast(`Connection successful — ${r.name} is reachable`);
              }}
            >
              Test connection
            </button>
          </p>
          </>
          )}
          <Check checked={s.enabled} onChange={(v) => set({ enabled: v })} label="Enable AI assistant" />
          <div className="grid2">
            {!openai && (
              <Field tour="ai-model" label="Model" hint="Sonnet works well for most tasks; use Opus for complex cases or Haiku for high chat volume at a lower cost.">
                <Select value={s.model} onChange={(v) => set({ model: v })} options={d.models.map((m: any) => [m.id, m.label])} />
              </Field>
            )}
          </div>
          <Field tour="ai-facts" label="Business facts" hint="Services, prices, location, business hours, contacts, and links (booking, price list)…">
            <Textarea value={s.facts} onChange={(v) => set({ facts: v })} rows={6} />
          </Field>
          <MoreFields id="ai-persona" values={[s.assistant_name, s.persona]}>
            <Field label="Chat name">
              <Input value={s.assistant_name} onChange={(v) => set({ assistant_name: v })} placeholder="z. B. Paula" />
            </Field>
            <Field tour="ai-persona" label="Tone and persona" hint="How should the assistant sound? Casual or formal? What should it avoid?">
              <Textarea value={s.persona} onChange={(v) => set({ persona: v })} rows={3} />
            </Field>
          </MoreFields>
          {key.trim() && !s.enabled && <p className="muted small">Tip: Enable the assistant before saving to start using it.</p>}
          {saveBtn}
        </div>
      )}
      {tab === 'knowledge' && (
        <div className="card" data-tour="ai-knowledge">
          <h2>Questions & answers</h2>
          <p className="muted small">The assistant treats only this information as fact. It will pass other questions to your team.</p>
          {s.knowledge.map((k: any, i: number) => (
            <div key={i} className="ai-qa">
              <Input value={k.q} onChange={(v) => set({ knowledge: s.knowledge.map((x: any, j: number) => (j === i ? { ...x, q: v } : x)) })} placeholder="Question, for example: How much does a website cost?" />
              <Textarea value={k.a} onChange={(v) => set({ knowledge: s.knowledge.map((x: any, j: number) => (j === i ? { ...x, a: v } : x)) })} rows={2} placeholder="Answer" />
              <button className="icon-btn" aria-label="Remove question" onClick={() => set({ knowledge: s.knowledge.filter((_: any, j: number) => j !== i) })}>
                ✕
              </button>
            </div>
          ))}
          <p>
            <button className="btn small secondary" onClick={() => set({ knowledge: [...s.knowledge, { q: '', a: '' }] })}>
              + Add question
            </button>
          </p>
          <Field label="Additional knowledge (free text)" hint="Processes, terms, delivery times, warranties, and privacy notes… Do not enter passwords or credentials.">
            <Textarea value={s.knowledge_text} onChange={(v) => set({ knowledge_text: v })} rows={8} />
          </Field>
          <Check checked={s.use_project_profile} onChange={(v) => set({ use_project_profile: v })} label={<>Include project profile {d.sources.profile ? <Badge tone="green">available</Badge> : <Badge>empty</Badge>}</>} />
          <Check checked={s.use_faq_blocks} onChange={(v) => set({ use_faq_blocks: v })} label={<>Include FAQ blocks from funnels and websites <Badge tone={d.sources.faq_count ? 'green' : 'gray'}>{d.sources.faq_count} questions</Badge></>} />
          <p className="muted small">Contact details, the latest 20 messages, and this knowledge are sent to Claude with each request. API keys, passwords, card numbers, and IBANs are removed first. Knowledge is cached, so repeated requests cost a fraction of the original.</p>
          {saveBtn}
        </div>
      )}
      {tab === 'bot' && <BotSettings s={s} set={set} d={d} saveBtn={saveBtn} />}
      {tab === 'bot' && <AiBookingSettings />}
      {tab === 'usage' && <Usage s={s} set={set} saveBtn={saveBtn} />}
    </div>
  );
}

function BotSettings({ s, set, d, saveBtn }: { s: any; set: (p: any) => void; d: any; saveBtn: ReactNode }) {
  const pipelines = useLoad(() => api.get<any[]>('/api/pipelines'), []);
  const pipe = (pipelines.data ?? []).find((p) => p.id === s.pipeline_id);
  const hours = s.business_hours;
  const setDay = (day: string, p: any) => set({ business_hours: { ...hours, [day]: { ...hours[day], ...p } } });
  return (
    <div className="card">
      <Field label="Website chat" hint={<>The bot replies in live chat (Settings → Live Chat). Its messages are marked in purple in the inbox and start with 🤖.</>}>
        <Select value={s.bot_mode} onChange={(v) => set({ bot_mode: v })} options={MODES} />
      </Field>
      {s.bot_mode !== 'off' && (
        <p className="small">
          {d.open_now ? 'Business is currently open' : 'Business is currently closed'} ({d.timezone}) — {d.bot_active_now ? <Badge tone="green">Bot is replying</Badge> : <Badge>Bot is quiet</Badge>}
          <span className="muted"> (status as of last save)</span>
        </p>
      )}
      <h2 style={{ marginTop: 16 }}>Business hours</h2>
      <p className="muted small">Set the same start and end time (for example, 00:00–00:00) to stay open all day.</p>
      <div className="ai-hours">
        {DAYS.map(([k, l]) => (
          <div key={k} className="ai-hours-row">
            <Check checked={hours[k]?.open} onChange={(v) => setDay(k, { open: v })} label={l} />
            <input type="time" value={hours[k]?.from ?? '09:00'} disabled={!hours[k]?.open} onChange={(e) => setDay(k, { from: e.target.value })} aria-label={`${l} from`} />
            <span className="muted">to</span>
            <input type="time" value={hours[k]?.to ?? '17:00'} disabled={!hours[k]?.open} onChange={(e) => setDay(k, { to: e.target.value })} aria-label={`${l} to`} />
          </div>
        ))}
      </div>
      <h2 style={{ marginTop: 16 }}>Handoff to your team</h2>
      <p className="muted small">The bot hands off when someone asks for a person, a keyword is used, it is unsure, or it reaches the reply limit. Your team receives an email, and the bot stays quiet for the rest of the conversation.</p>
      <Field label="Keywords that trigger an immediate handoff">
        <TagInput value={s.handoff_keywords} onChange={(v) => set({ handoff_keywords: v })} placeholder="Keyword + Enter" />
      </Field>
      <Field label="Handoff message">
        <Input value={s.handoff_message} onChange={(v) => set({ handoff_message: v })} />
      </Field>
      <MoreFields id="ai-bot-handoff">
      <div className="grid2">
        <Field label={`Minimum confidence: ${Math.round(s.min_confidence * 100)}%`} hint="Below this score, the bot hands off instead of guessing.">
          <input type="range" min={0} max={100} step={5} value={Math.round(s.min_confidence * 100)} onChange={(e) => set({ min_confidence: Number(e.target.value) / 100 })} />
        </Field>
        <Field label="Maximum bot replies per conversation">
          <Input type="number" min={1} max={50} value={s.max_bot_replies} onChange={(v) => set({ max_bot_replies: Number(v) })} />
        </Field>
      </div>
      </MoreFields>
      <h2 style={{ marginTop: 16 }}>Leads</h2>
      <Check checked={s.lead_capture} onChange={(v) => set({ lead_capture: v })} label="Ask for a name and email if missing, then update the contact" />
      <Check checked={s.create_opportunity} onChange={(v) => set({ create_opportunity: v })} label="Create an opportunity when the contact shows buying interest" />
      {s.create_opportunity && (
        <div className="grid2">
          <Field label="Pipeline">
            <Select value={s.pipeline_id} onChange={(v) => set({ pipeline_id: v, stage_id: '' })} placeholder="choose…" options={(pipelines.data ?? []).map((p) => [p.id, p.name])} />
          </Field>
          {pipe && (
            <Field label="Stufe">
              <Select value={s.stage_id} onChange={(v) => set({ stage_id: v })} placeholder="first stage" options={pipe.stages.map((x: any) => [x.id, x.name])} />
            </Field>
          )}
        </div>
      )}
      <Check checked={s.create_task} onChange={(v) => set({ create_task: v })} label="Create a “Follow up with chat lead” task when the contact shows buying interest" />
      <h2 style={{ marginTop: 16 }}>E-Mail</h2>
      <Check checked={s.email_drafts} onChange={(v) => set({ email_drafts: v })} label="Create a reply draft for incoming emails" />
      <p className="muted small">The assistant never sends emails. Drafts appear in the conversation for review, sending, or deletion (up to 30 per hour).</p>
      {saveBtn}
    </div>
  );
}

function Usage({ s, set, saveBtn }: { s: any; set: (p: any) => void; saveBtn: ReactNode }) {
  const u = useLoad(() => api.get<any>('/api/ai/usage?limit=200'), []);
  if (!u.data) return u.error ? <Empty>{u.error}</Empty> : <Spinner />;
  const m = u.data.month;
  const pct = Math.min(100, (m.cost_usd / m.limit_usd) * 100);
  const label = (p: string) => u.data.purposes[p] ?? p;
  return (
    <>
      <SortableGrid id="ai-assistant.stats" className="stats">
        <Stat label="Cost this month" value={usd(m.cost_usd)} sub={<>of {usd(m.limit_usd)} limit</>} />
        <Stat label="Tokens" value={n(m.tokens)} sub={m.token_limit ? `of ${n(m.token_limit)}` : 'No token limit'} />
        <Stat label="AI requests" value={n(m.calls)} sub={`since ${new Date(m.since).toLocaleDateString('en-US')}`} />
      </SortableGrid>
      <div className="card">
        <div className="bar" style={{ marginBottom: 12 }}>
          <div style={{ width: `${pct}%`, background: pct >= 100 ? 'var(--red)' : pct > 80 ? 'var(--yellow)' : undefined }} />
        </div>
        <div className="grid2">
          <Field label="Monthly limit (USD)" hint="Once reached, the assistant stops until the next month. The chat bot will hand conversations to your team.">
            <Input type="number" min={0.01} step={1} value={s.monthly_limit_usd} onChange={(v) => set({ monthly_limit_usd: Number(v) })} />
          </Field>
          <Field label="Monthly token limit (0 = none)">
            <Input type="number" min={0} step={10000} value={s.monthly_token_limit} onChange={(v) => set({ monthly_token_limit: Number(v) })} />
          </Field>
        </div>
        {saveBtn}
        <p className="muted small">Costs are estimates based on Anthropic list prices, including prompt caching. The Anthropic Console shows the final charges.</p>
      </div>
      {u.data.by_purpose.length > 0 && (
        <div className="table-wrap" style={{ marginTop: 14 }}>
          <table className="t">
            <thead>
              <tr>
                <th>Purpose</th>
                <th>Requests</th>
                <th>Tokens</th>
                <th>Cached</th>
                <th>Costs</th>
              </tr>
            </thead>
            <tbody>
              {u.data.by_purpose.map((p: any) => (
                <tr key={p.purpose}>
                  <td>{label(p.purpose)}</td>
                  <td>{n(p.calls)}</td>
                  <td>{n(p.tokens)}</td>
                  <td>{n(p.cached_tokens)}</td>
                  <td>{usd(p.cost_usd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h2 style={{ marginTop: 18 }}>Recent requests</h2>
      {u.data.recent.length ? (
        <div className="table-wrap">
          <table className="t">
            <thead>
              <tr>
                <th>Time</th>
                <th>Purpose</th>
                <th>Model</th>
                <th>Status</th>
                <th>Input / output / cache</th>
                <th>Costs</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {u.data.recent.map((r: any) => (
                <tr key={r.id}>
                  <td className="small">{dt(r.created_at)}</td>
                  <td>
                    {label(r.purpose)}
                    {r.conversation_id && (
                      <>
                        {' '}
                        <Link to={`conversations/${r.conversation_id}`}>
                          <Icon name="chat" size={12} />
                        </Link>
                      </>
                    )}
                  </td>
                  <td className="small mono">{r.model}</td>
                  <td>
                    <Badge tone={STATUS[r.status]?.[1] ?? 'gray'}>{STATUS[r.status]?.[0] ?? r.status}</Badge>
                  </td>
                  <td className="small">
                    {n(r.input_tokens)} / {n(r.output_tokens)} / {n(r.cache_read_tokens + r.cache_write_tokens)}
                  </td>
                  <td>{usd(r.cost_usd)}</td>
                  <td className="small muted" style={{ maxWidth: 260 }}>
                    {r.error}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No AI requests yet.</Empty>
      )}
    </>
  );
}

// --- inbox ---------------------------------------------------------------------------------

/** "Antwort vorschlagen" next to the composer: the draft lands in the text box, nothing is sent. */
export function AiComposerAddon({ contactId, conversationId, channel, setDraft }: { contactId: string; conversationId?: string; channel: string; setDraft: (body: string, subject?: string) => void }) {
  const status = useAiStatus();
  const [hint, setHint] = useState('');
  const [busy, setBusy] = useState(false);
  if (!status.data?.enabled) return null;
  const go = async () => {
    setBusy(true);
    const r = await act(() => api.post('/api/ai/suggest', { conversation_id: conversationId, contact_id: conversationId ? undefined : contactId, channel, instruction: hint }));
    setBusy(false);
    if (r) {
      setDraft(r.text, r.subject);
      toast('Suggestion added. Review it before sending.');
    }
  };
  return (
    <div className="ai-addon">
      <button type="button" className="btn small secondary" disabled={busy} onClick={go} title="Write a draft with the AI assistant">
        <Icon name="ai" size={14} /> {busy ? 'Schreibt…' : 'Antwort vorschlagen'}
      </button>
      <input value={hint} onChange={(e) => setHint(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !busy && go()} placeholder="Instruction for the AI (optional)" aria-label="Instruction for the AI" />
    </div>
  );
}

/** Side panel in Konversationen: bot status, handoff, summary + next step. */
export function AiPanel({ conversationId, refreshKey }: { conversationId: string; refreshKey?: unknown }) {
  const st = useLoad(() => api.get<any>(`/api/ai/conversations/${conversationId}`).catch(() => null), [conversationId, refreshKey]);
  const [busy, setBusy] = useState(false);
  const d = st.data;
  if (!d?.enabled) return null;
  const setBot = async (bot_status: string) => {
    const r = await act(() => api.patch(`/api/ai/conversations/${conversationId}`, { bot_status }), bot_status === 'active' ? 'Bot wieder aktiv' : 'Bot pausiert');
    if (r) st.setData(r);
  };
  return (
    <aside className="ai-panel" data-tour="ai-panel">
      <h3>
        <Icon name="ai" /> AI assistant
      </h3>
      {d.bot_mode !== 'off' && (
        <section>
          <div className="muted small">Live chat bot</div>
          {d.bot_status === 'active' && (
            <p>
              <Badge tone="green">active</Badge> <span className="small muted">{d.bot_replies} responses</span>
            </p>
          )}
          {d.bot_status === 'handoff' && (
            <p>
              <Badge tone="yellow">Handed off to team</Badge>
              <br />
              <span className="small">{d.handoff_reason}</span>
              <br />
              <span className="small muted">{dt(d.handoff_at)}</span>
            </p>
          )}
          {d.bot_status === 'paused' && (
            <p>
              <Badge>paused</Badge>
            </p>
          )}
          {d.bot_status === 'active' ? (
            <button className="btn small secondary" onClick={() => setBot('paused')}>
              Pause bot
            </button>
          ) : (
            <button className="btn small secondary" onClick={() => setBot('active')}>
              Resume bot
            </button>
          )}
        </section>
      )}
      <section>
        <div className="row" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="muted small">Summary</span>
          <button
            className="btn small"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await act(() => api.post('/api/ai/summarize', { conversation_id: conversationId }));
              setBusy(false);
              if (r) st.setData({ ...d, ...r });
            }}
          >
            {busy ? 'Summarizing…' : d.summary ? 'Refresh summary' : 'Summarize'}
          </button>
        </div>
        {d.summary ? (
          <>
            <p className="ai-summary">{d.summary}</p>
            {d.next_step && (
              <p className="ai-next">
                <strong>Next step:</strong> {d.next_step}
              </p>
            )}
            <div className="muted small">{dt(d.summary_at)}</div>
          </>
        ) : (
          <p className="muted small">Get a concise summary and next step with one click.</p>
        )}
      </section>
      {(d.opportunity_id || d.task_id) && (
        <section>
          <div className="muted small">Created by the bot</div>
          {d.opportunity_id && (
            <p>
              <Link to="opportunities">
                <Icon name="deal" size={14} /> Opportunity
              </Link>
            </p>
          )}
          {d.task_id && (
            <p>
              <Link to="tasks">
                <Icon name="todo" size={14} /> Task
              </Link>
            </p>
          )}
        </section>
      )}
    </aside>
  );
}

// --- workflow step -------------------------------------------------------------------------

const TEXT_FIELDS: [string, string][] = [
  ['company', "Company"],
  ['city', 'Ort'],
  ['country', "Country"],
  ['website', 'Website'],
  ['source', "Source"],
];

export function AiTextStep({ step, set, customFields }: { step: any; set: (p: any) => void; customFields: any[] }) {
  const target = step.target ?? 'field';
  return (
    <>
      <Field label="AI instructions" hint="Contact details and recent messages are included automatically.">
        <Textarea value={step.prompt} onChange={(v) => set({ prompt: v })} rows={6} placeholder="For example: Write a personal introduction for {{contact.first_name}} that fits their tags." />
      </Field>
      <MergeHint />
      <Field label="Result">
        <Select
          value={target}
          onChange={(v) => set({ target: v })}
          options={[
            ['field', 'Write to a field'],
            ['email_draft', 'Save as an email draft (not sent)'],
            ['note', 'Save as a note'],
          ]}
        />
      </Field>
      {target === 'field' && (
        <Field label="Field" hint="Use it in emails with {{contact.custom.<field>}}, for example.">
          <Select value={step.field} onChange={(v) => set({ field: v })} placeholder="choose…" options={[...customFields.map((f: any) => [`custom.${f.key}`, `Feld: ${f.label}`] as [string, string]), ...TEXT_FIELDS]} />
        </Field>
      )}
      {target === 'email_draft' && (
        <Field label="Subject (placeholders allowed)">
          <Input value={step.subject} onChange={(v) => set({ subject: v })} />
        </Field>
      )}
      <p className="muted small">Uses the AI assistant (Settings → AI Assistant) and counts toward the monthly limit. Errors, such as a reached limit, appear in the workflow log.</p>
    </>
  );
}
