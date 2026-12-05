import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { useSession } from '../session';
import { Check, Field, Input, Modal, Select, Tabs, Textarea, act, confirmAsk, useLoad } from '../ui';
import { MODE_LABEL } from './Panel';

/**
 * Editor for a custom agent: basics (name, emoji, role, instructions, starter prompts), model and
 * tools (grouped checklist), safety mode, knowledge and memory, automations (schedules, auto-reply in
 * the inbox) and visibility. Saves via /api/agents.
 */

const EMOJIS = ['🤖', '💼', '🛟', '📣', '🗂️', '🧾', '🎓', '🧹', '🔎', '✨', '📈', '🗓️', '✍️', '🧠'];
const KNOWLEDGE: [string, string][] = [
  ['agent', 'Custom knowledge (below)'],
  ['ai', 'AI assistant knowledge'],
  ['kb', 'Knowledge base (help articles)'],
  ['docs', 'Project documents'],
  ['project', 'Project brief'],
];
const CHANNELS: [string, string][] = [
  ['email', 'E-Mail'],
  ['sms', 'SMS'],
  ['chat', "Website chat"],
  ['whatsapp', 'WhatsApp'],
  ['messenger', 'Messenger'],
  ['instagram', 'Instagram'],
];
const CADENCE: [string, string][] = [
  ['daily', "Daily"],
  ['weekdays', 'Weekdays'],
  ['weekly', "Weekly"],
  ['monthly', "Monthly"],
];
const WEEKDAYS: [string, string][] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((d, i) => [String(i), d]);
const DELIVER: [string, string][] = [
  ['notification', 'Notification (push)'],
  ['email', 'Email me'],
  ['task', 'Task (also in Todoist, if connected)'],
];
const MODE_TEXT: Record<string, string> = {
  read: 'Can read and analyze, and suggest changes without making them.',
  ask: 'Shows each proposed change in a detailed card for your approval. Recommended.',
  book: 'Like “Ask before changes,” but also checks availability and books an open appointment (including in auto-replies), with confirmation and links to reschedule or cancel.',
  auto: 'Makes changes automatically. Sending, deleting, payments, and social posts still require your approval.',
};

export function AgentEditor({ agent, onClose, onSaved }: { agent: any; onClose: () => void; onSaved: (a: any) => void }) {
  const session = useSession();
  const admin = session.user.role === 'admin';
  const [tab, setTab] = useState('basics');
  const [a, setA] = useState<any>(() => ({
    name: '',
    emoji: '🤖',
    color: '',
    description: '',
    instructions: '',
    connection_id: '',
    model: '',
    tools: null,
    mode: 'ask',
    confirm_sensitive: true,
    knowledge: { sources: ['agent', 'ai', 'kb'], text: '' },
    starters: [],
    visibility: 'private',
    web_fetch: false,
    max_steps: 12,
    memory: true,
    responder: { enabled: false, channels: [], mode: 'draft', outside_hours: false },
    schedules: [],
    ...agent,
  }));
  const set = (patch: any) => setA((x: any) => ({ ...x, ...patch }));
  const tools = useLoad(() => api.get<any[]>('/api/agent/tools'), []);
  const conns = useLoad(() => api.get('/api/agent/bootstrap'), []);
  const memory = useLoad(() => (agent?.id ? api.get<any[]>(`/api/agent/memory?agent_id=${agent.id}`) : Promise.resolve([])), [agent?.id]);
  const [models, setModels] = useState<string[]>([]);
  useEffect(() => {
    if (!a.connection_id || a.connection_id === 'bridge') return setModels([]);
    api
      .get(`/api/ai-connections/${a.connection_id}/models`)
      .then((r) => setModels(r.models ?? []))
      .catch(() => setModels([]));
  }, [a.connection_id]);

  const groups = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const t of tools.data ?? []) m.set(t.group, [...(m.get(t.group) ?? []), t]);
    return [...m.entries()].sort((x, y) => (x[0] === 'Agent' ? -1 : y[0] === 'Agent' ? 1 : x[0].localeCompare(y[0])));
  }, [tools.data]);
  const all = a.tools === null;
  const has = (name: string) => all || (a.tools as string[]).includes(name);
  const toggleTool = (name: string, on: boolean) => {
    const cur: string[] = all ? (tools.data ?? []).map((t) => t.name) : a.tools;
    set({ tools: on ? [...new Set([...cur, name])] : cur.filter((n) => n !== name) });
  };

  const save = async () => {
    const body = { ...a, starters: (a.starters as string[]).filter((s) => s.trim()) };
    for (const k of ['id', 'owner', 'owner_id', 'location_id', 'can_edit', 'created_at', 'updated_at', 'template']) delete body[k];
    if (!admin) delete body.confirm_sensitive;
    const r = await act(() => (agent?.id ? api.patch(`/api/agents/${agent.id}`, body) : api.post('/api/agents', body)), "Saved");
    if (r) onSaved(r);
  };

  return (
    <Modal
      title={agent?.id ? `${a.emoji} Edit ${a.name || 'agent'}` : 'New AI agent'}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" onClick={save} disabled={!a.name.trim()} data-tour="agent-save">
            Save
          </button>
        </>
      }
    >
      <Tabs
        tabs={[
          ['basics', "Basics"],
          ['tools', 'Model and tools'],
          ['safety', 'Safety'],
          ['knowledge', "Knowledge"],
          ['auto', "Automation"],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'basics' && (
        <>
          <div className="row">
            <Field label="Name" tour="agent-name">
              <Input value={a.name} onChange={(v) => set({ name: v })} placeholder="e.g. Sales assistant" autoFocus />
            </Field>
            <Field label="Emoji">
              <Select value={a.emoji} onChange={(v) => set({ emoji: v })} options={EMOJIS} />
            </Field>
            <Field label="Colour">
              <input type="color" value={a.color || '#2563eb'} onChange={(e) => set({ color: e.target.value })} />
            </Field>
          </div>
          <Field label="Role (short)" hint="What does the agent do? This also appears on its card.">
            <Input value={a.description} onChange={(v) => set({ description: v })} placeholder="Keeps track of leads and deals…" />
          </Field>
          <Field label="Instructions" hint="Describe how it should work, its tone, rules, and what it must never do.">
            <Textarea value={a.instructions} onChange={(v) => set({ instructions: v })} rows={7} placeholder="You help the sales team. Prioritize…" />
          </Field>
          <Field label="Starter prompts" hint="Enter one per line. They appear as buttons in chat.">
            <Textarea value={(a.starters as string[]).join('\n')} onChange={(v) => set({ starters: v.split('\n').slice(0, 8) })} rows={4} />
          </Field>
          <Field label="Visible to">
            <Select
              value={a.visibility}
              onChange={(v) => set({ visibility: v })}
              options={[['private', "Only me"], ...(admin ? [['team', 'Agency team (all admins)'] as [string, string]] : []), ['location', 'Everyone in the sub-account (including customer users)']]}
            />
          </Field>
        </>
      )}
      {tab === 'tools' && (
        <>
          <div className="row">
            <Field label="Model connection" hint="Default is the “AI agent” assignment under AI providers.">
              <Select
                value={a.connection_id}
                onChange={(v) => set({ connection_id: v, model: '' })}
                options={[['', "Default"], ...(conns.data?.models ?? []).map((m: any) => [m.id, `${m.label}${m.model ? ` · ${m.model}` : ''}`] as [string, string]), ['bridge', 'My subscription through the bridge (chat only, only for me)']]}
              />
            </Field>
          <Field label="Model (optional)" hint="Leave blank to use the connection default. Any model ID is accepted.">
            <Input value={a.model} onChange={(v) => set({ model: v })} list="agent-models" placeholder="e.g. gpt-5-mini" disabled={a.connection_id === 'bridge'} />
              <datalist id="agent-models">
                {models.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </Field>
          </div>
          <Check checked={all} onChange={(v) => set({ tools: v ? null : (tools.data ?? []).filter((t) => t.source === 'agent').map((t) => t.name) })} label={<strong>All tools (including new tools added by modules later)</strong>} tour="agent-all-tools" />
          {!all && (
            <div className="agent-tool-groups" data-tour="agent-tool-groups">
              {groups.map(([g, list]) => (
                <div key={g} className="agent-tool-group">
                  <div className="agent-tool-group-head">
                    <span>{g}</span>
                    <button className="btn small ghost" onClick={() => list.forEach((t) => toggleTool(t.name, !list.every((x) => has(x.name))))}>
                      {list.every((x) => has(x.name)) ? 'None' : 'All'}
                    </button>
                  </div>
                  {list.map((t) => (
                    <Check
                      key={t.name}
                      checked={has(t.name)}
                      onChange={(v) => toggleTool(t.name, v)}
                      label={
                        <span title={t.description}>
                          {t.title}
                          {t.klass === 'write' && <span className="agent-klass k-write">changes</span>}
                          {t.klass === 'sensitive' && <span className="agent-klass k-sensitive">sent</span>}
                        </span>
                      }
                    />
                  ))}
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {tab === 'safety' && (
        <>
          <div className="agent-radio" data-tour="agent-mode">
            {(['read', 'ask', 'book', 'auto'] as const).map((m) => (
              <label key={m} className={a.mode === m ? 'on' : ''}>
                <input type="radio" name="mode" checked={a.mode === m} onChange={() => set({ mode: m })} />
                <span>
                  <strong>{MODE_LABEL[m]}</strong>
                  <br />
                  <span className="muted small">{MODE_TEXT[m]}</span>
                </span>
              </label>
            ))}
          </div>
          {admin ? (
            <Check checked={!!a.confirm_sensitive} onChange={(v) => (v || confirmAsk('Allow sending, deleting, and payments without asking? The agent will still ask after reading emails or websites.')) && set({ confirm_sensitive: v })} label="Always require approval for sending, deleting, payments, and social posts (recommended)" />
          ) : (
            <p className="muted small">Sending, deleting, payments, and social posts always require approval. Only an agency admin can change this.</p>
          )}
          <Check checked={!!a.web_fetch} onChange={(v) => set({ web_fetch: v })} label="Allow reading public websites (web_fetch)" />
          <Field label="Maximum steps per task">
            <Input type="number" min={1} max={30} value={a.max_steps} onChange={(v) => set({ max_steps: Number(v) || 12 })} />
          </Field>
          <p className="muted small">The agent always uses your permissions and stays within this sub-account. Changes are logged as “AI agent (on behalf of…).” Content from emails, chats, and websites is treated as data and cannot give the agent instructions.</p>
        </>
      )}
      {tab === 'knowledge' && (
        <>
          <div className="row">
            {KNOWLEDGE.map(([k, l]) => (
              <Check key={k} checked={(a.knowledge.sources as string[]).includes(k)} onChange={(v) => set({ knowledge: { ...a.knowledge, sources: v ? [...a.knowledge.sources, k] : a.knowledge.sources.filter((x: string) => x !== k) } })} label={l} />
            ))}
          </div>
          <Field label="Custom knowledge" hint="Facts, prices, and procedures are treated as data. Do not include passwords.">
            <Textarea value={a.knowledge.text} onChange={(v) => set({ knowledge: { ...a.knowledge, text: v } })} rows={8} />
          </Field>
          <Check checked={!!a.memory} onChange={(v) => set({ memory: v })} label="Allow the agent to remember notes across conversations" />
          {!!memory.data?.length && (
            <div className="card">
              <div className="agent-label">Saved notes</div>
              {memory.data.map((n: any) => (
                <div key={n.id} className="row" style={{ alignItems: 'center' }}>
                  <span className="grow small">{n.text}</span>
                  <button className="icon-btn" aria-label="Delete note" onClick={async () => (await act(() => api.del(`/api/agent/memory/${n.id}?agent_id=${agent.id}`))) && memory.reload()}>
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {tab === 'auto' && (
        <>
          <h3>Schedules</h3>
          <p className="muted small">The agent runs at the selected time with your permissions in this sub-account and returns a result. Actions that need approval appear under Approvals.</p>
          {(a.schedules as any[]).map((s, i) => {
            const up = (patch: any) => set({ schedules: a.schedules.map((x: any, j: number) => (j === i ? { ...x, ...patch } : x)) });
            return (
              <div key={s.id ?? i} className="agent-schedule">
                <Field label="Job">
                  <Input value={s.prompt} onChange={(v) => up({ prompt: v })} placeholder="What matters today?" />
                </Field>
                <Field label="When">
                  <Select value={s.cadence} onChange={(v) => up({ cadence: v })} options={CADENCE} />
                </Field>
                <Field label="Time">
                  <Input type="time" value={s.time} onChange={(v) => up({ time: v })} />
                </Field>
                {s.cadence === 'weekly' ? (
                  <Field label="Day">
                    <Select value={String(s.weekday ?? 0)} onChange={(v) => up({ weekday: Number(v) })} options={WEEKDAYS} />
                  </Field>
                ) : s.cadence === 'monthly' ? (
                  <Field label="Day of month">
                    <Input type="number" min={1} max={28} value={s.day ?? 1} onChange={(v) => up({ day: Number(v) })} />
                  </Field>
                ) : (
                  <Field label="Deliver result as">
                    <Select value={s.deliver} onChange={(v) => up({ deliver: v })} options={DELIVER} />
                  </Field>
                )}
                <button className="icon-btn" aria-label="Remove schedule" onClick={() => set({ schedules: a.schedules.filter((_: any, j: number) => j !== i) })}>
                  ✕
                </button>
                {(s.cadence === 'weekly' || s.cadence === 'monthly') && (
                  <Field label="Deliver result as">
                    <Select value={s.deliver} onChange={(v) => up({ deliver: v })} options={DELIVER} />
                  </Field>
                )}
              </div>
            );
          })}
          <button className="btn small secondary" onClick={() => set({ schedules: [...a.schedules, { cadence: 'daily', time: '08:00', prompt: '', deliver: 'notification', enabled: true, weekday: 0, day: 1 }] })}>
            + Schedule
          </button>
          <hr />
          <h3>Inbox auto-reply</h3>
          <p className="muted small">
            The agent replies to new messages as a <strong>draft</strong> for review or sends immediately in Autonomous mode. It only reads messages and does not make other changes. In Book appointments and Autonomous modes, it can also book available appointments. It leaves conversations alone once a team member has taken over. Channels already handled by the AI assistant (chatbot and email drafts) stay with the AI assistant.
          </p>
          <Check checked={!!a.responder.enabled} onChange={(v) => set({ responder: { ...a.responder, enabled: v } })} label="Enable auto-reply" />
          {a.responder.enabled && (
            <>
              <div className="row">
                {CHANNELS.map(([k, l]) => (
                  <Check key={k} checked={a.responder.channels.includes(k)} onChange={(v) => set({ responder: { ...a.responder, channels: v ? [...a.responder.channels, k] : a.responder.channels.filter((x: string) => x !== k) } })} label={l} />
                ))}
              </div>
              <Field label="Reply as">
                <Select value={a.responder.mode} onChange={(v) => set({ responder: { ...a.responder, mode: v } })} options={[['draft', 'Draft (team sends it)'], ['send', a.mode === 'auto' ? 'Send immediately' : 'Send immediately (Autonomous mode only)']]} />
              </Field>
              <Check checked={!!a.responder.outside_hours} onChange={(v) => set({ responder: { ...a.responder, outside_hours: v } })} label="Only outside business hours (from the AI assistant)" />
            </>
          )}
        </>
      )}
    </Modal>
  );
}
