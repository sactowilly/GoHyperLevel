import { useEffect, useState } from 'react';
import { Icon } from '../icons';
import { api, dt } from '../api';
import { Badge, Check, Empty, Field, Input, Link, Modal, Select, Spinner, Textarea, act, useLoad } from '../ui';
import { MoreFields } from '../areas/fields';

/** AI phone agent settings, call history, and the workflow outcome filter. */

const MODES: [string, string][] = [
  ['off', 'Never (agent off)'],
  ['no_answer', 'Unanswered calls instead of voicemail'],
  ['after_hours', 'Outside business hours (see schedule above)'],
  ['always', 'Every call'],
];

export const VOICE_OUTCOMES: [string, string][] = [
  ['booked', 'Appointment booked'],
  ['transferred', 'Call transferred'],
  ['message', 'Message taken'],
  ['opportunity', "Opportunity created"],
  ['task', "Task created"],
  ['sms_link', 'Booking link sent by SMS'],
  ['answered', 'Questions answered'],
  ['hangup', 'Hung up without a request'],
  ['voicemail', 'Voicemail'],
  ['limit', 'Limit reached'],
  ['error', "Technical error"],
];
const OUTCOME_TONE: Record<string, 'green' | 'blue' | 'yellow' | 'red' | 'gray' | 'purple'> = {
  booked: 'green',
  transferred: 'blue',
  message: 'purple',
  opportunity: 'green',
  task: 'purple',
  sms_link: 'blue',
  answered: 'gray',
  hangup: 'gray',
  voicemail: 'yellow',
  limit: 'yellow',
  error: 'red',
};

export function VoiceAiSettings() {
  const info = useLoad(() => api.get<any>('/api/voice-ai/settings'), []);
  const [s, setS] = useState<any>();
  useEffect(() => setS(info.data?.settings), [info.data]);
  if (!s || !info.data) return info.error ? <Empty>{info.error}</Empty> : <Spinner />;
  const d = info.data;
  const set = (p: any) => setS({ ...s, ...p });
  const pipe = d.pipelines.find((p: any) => p.id === s.pipeline_id);
  const save = async () => {
    const r = await act(() => api.put('/api/voice-ai/settings', s), "Saved");
    if (r) info.setData(r);
  };
  const stats = Object.entries(d.stats ?? {}) as [string, number][];
  const toggleCal = (id: string, on: boolean) => set({ calendar_ids: on ? [...s.calendar_ids, id] : s.calendar_ids.filter((x: string) => x !== id) });
  return (
    <div className="card voice-ai" style={{ marginTop: 14 }} data-tour="voice-ai">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>
          <Icon name="bot" size={18} /> AI phone agent
        </h2>
        {d.settings.mode === 'off' ? <Badge>Off</Badge> : d.active_now ? <Badge tone="green">Accepting calls</Badge> : <Badge tone="yellow">On standby</Badge>}
      </div>
      <p className="muted small">
        Claude answers calls using the AI assistant’s knowledge. It can book appointments, take messages, or transfer callers. The summary and transcript appear in the call log and on the contact record.
      </p>
      {!d.ai_ready && (
        <p className="voice-warn small">
          <Icon name="ai" size={14} /> {d.ai_problem} <Link to="settings/ai">Set up the AI assistant</Link> to let the agent answer calls.
        </p>
      )}
      {!d.telephony_ready && <p className="voice-warn small">Enter your Twilio credentials and phone number above first.</p>}

      <div className="grid2">
        <Field label="When should the agent answer?" tour="voice-mode">
          <Select value={s.mode} onChange={(v) => set({ mode: v })} options={MODES} />
        </Field>
        <Field label="Voice" hint={
            <>
              The agent speaks US English (en-US). Twilio offers neural voices from Amazon Polly and Google. Joanna from Amazon Polly is the default. For custom voices and live streaming, open <Link to="settings/voice">Settings → Voice</Link>.
            </>
          }>
          <Select value={s.voice} onChange={(v) => set({ voice: v })} options={d.voices.map((v: any) => [v.id, v.label])} />
        </Field>
      </div>
      <Field tour="voice-greeting" label="Greeting" hint="Use {{location.name}} for the business name and {{contact.first_name}} if the caller’s number is recognized. Tell callers they’re speaking with an AI agent.">
        <Textarea value={s.greeting} onChange={(v) => set({ greeting: v })} rows={2} />
      </Field>
      <Field label="Instructions" hint="Give the agent clear tasks and limits." tour="voice-instructions">
        <Textarea value={s.instructions} onChange={(v) => set({ instructions: v })} rows={4} placeholder="Book initial consultations. Transfer urgent calls immediately. Do not quote prices." />
      </Field>
      <MoreFields id="voice-ai-persona" values={[s.persona]}>
        <Field label="Phone persona" hint="Add call-specific guidance to the AI assistant’s tone and knowledge.">
          <Textarea value={s.persona} onChange={(v) => set({ persona: v })} rows={4} placeholder="Stay calm, friendly, and professional. Introduce yourself as the practice’s AI assistant." />
        </Field>
      </MoreFields>
      <Field label="Sign-off">
        <Input value={s.goodbye} onChange={(v) => set({ goodbye: v })} />
      </Field>

      <hr />
      <h3>What the agent can do</h3>
      <Check checked={s.booking} onChange={(v) => set({ booking: v })} label="Book available appointments and confirm their date and time" />
      {s.booking && (
        <div className="voice-indent">
          {d.calendars.length ? (
            <>
              <div className="muted small">Calendars. Leave all unchecked to use up to three active calendars.</div>
              <div className="voice-cals">
                {d.calendars.map((c: any) => (
                  <Check key={c.id} checked={s.calendar_ids.includes(c.id)} onChange={(v) => toggleCal(c.id, v)} label={`${c.name}${c.active ? '' : ' (inactive)'}`} />
                ))}
              </div>
            </>
          ) : (
            <p className="muted small">
              <Link to="calendars">Create a calendar</Link> to book appointments.
            </p>
          )}
          <Check checked={s.booking_sms} onChange={(v) => set({ booking_sms: v })} label="Text the appointment details and a cancellation link after booking" />
        </div>
      )}
      <Check checked={s.sms_link} onChange={(v) => set({ sms_link: v })} label="Text an online booking link when the caller asks for one" />
      <Check checked={s.tasks} onChange={(v) => set({ tasks: v })} label="Turn messages into callback tasks and create tasks on request" />
      <Check checked={s.transfer} onChange={(v) => set({ transfer: v })} label="Transfer callers to a person on request" />
      {s.transfer && (
        <div className="voice-indent">
          <Field label="Transfer number" hint={`Leave blank to use the forwarding numbers above${d.forward?.length ? ` (${d.forward.join(', ')})` : ''} and available browser phones. If no one answers, the agent takes a message.`}>
            <Input value={s.transfer_number} onChange={(v) => set({ transfer_number: v })} placeholder="+12025550147" />
          </Field>
        </div>
      )}
      <div className="grid2">
        <Field label="Create opportunities for interested callers" hint="Choose a pipeline to enable opportunity creation.">
          <Select value={s.pipeline_id} onChange={(v) => set({ pipeline_id: v, stage_id: '' })} placeholder="Off" options={d.pipelines.map((p: any) => [p.id, p.name])} />
        </Field>
        {pipe && (
          <Field label="Stage">
            <Select value={s.stage_id} onChange={(v) => set({ stage_id: v })} placeholder="First stage" options={pipe.stages.map((st: any) => [st.id, st.name])} />
          </Field>
        )}
      </div>

      <hr />
      <h3>Limits and notifications</h3>
      <Check checked={s.notify_email} onChange={(v) => set({ notify_email: v })} label="Email the team a summary after each AI call" />
      <Check checked={s.notify_push} onChange={(v) => set({ notify_push: v })} label="Send a mobile push notification where enabled" />
      <MoreFields id="voice-ai-limits" label="Limits and costs">
      <div className="grid2">
        <Field label="Maximum duration in minutes">
          <Input type="number" min={1} max={30} value={s.max_minutes} onChange={(v) => set({ max_minutes: Number(v) })} />
        </Field>
        <Field label="Maximum turns per call" hint="At the limit, the agent says goodbye and the team receives a call summary.">
          <Input type="number" min={2} max={40} value={s.max_turns} onChange={(v) => set({ max_turns: Number(v) })} />
        </Field>
      </div>
      <p className="muted small">
        Each turn and the final summary use one Claude request and count toward the AI assistant’s monthly limit. Twilio charges separately for call minutes, speech recognition, and neural voices. Use the “AI call ended” workflow trigger to automate follow-ups.
      </p>
      </MoreFields>
      {stats.length > 0 && (
        <div className="voice-stats">
          <span className="muted small">Last 30 days:</span>
          {stats.map(([k, v]) => (
            <Badge key={k} tone={OUTCOME_TONE[k] ?? 'gray'}>
              {d.outcomes[k] ?? k}: {v}
            </Badge>
          ))}
        </div>
      )}
      <p>
        <button className="btn" onClick={save}>
          Save
        </button>
      </p>
    </div>
  );
}

/** Call log action that opens the transcript of an AI call. */
export function AiCallButton({ callId }: { callId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn small secondary" onClick={() => setOpen(true)} title="View the AI call transcript">
        <Icon name="bot" size={14} /> AI call transcript
      </button>
      {open && <AiCallModal callId={callId} onClose={() => setOpen(false)} />}
    </>
  );
}

function AiCallModal({ callId, onClose }: { callId: string; onClose: () => void }) {
  const r = useLoad(() => api.get<any>(`/api/voice-ai/calls/${encodeURIComponent(callId)}`), [callId]);
  const v = r.data;
  return (
    <Modal title="AI call" onClose={onClose} wide>
      {!v ? (
        r.error ? <Empty>{r.error}</Empty> : <Spinner />
      ) : (
        <div className="voice-call">
          <div className="row" style={{ alignItems: 'center', gap: 8 }}>
            {v.outcome ? <Badge tone={OUTCOME_TONE[v.outcome] ?? 'gray'}>{v.outcome_label}</Badge> : <Badge tone="blue">In progress</Badge>}
            <span className="muted small">
              {dt(v.started_at)} · {v.from_number || 'Caller ID withheld'} · {v.turns} {v.turns === 1 ? 'turn' : 'turns'}
            </span>
            {v.contact_id && <Link to={`contacts/${v.contact_id}`}>{v.contact_name || "Contact"}</Link>}
          </div>
          {v.summary && <p>{v.summary}</p>}
          {v.next_step && (
            <p className="small">
              <strong>Next step:</strong> {v.next_step}
            </p>
          )}
          {v.actions.some((a: any) => a.type !== 'invalid') && (
            <ul className="voice-actions small">
              {v.actions
                .filter((a: any) => a.type !== 'invalid')
                .map((a: any, i: number) => (
                  <li key={i} className={a.ok ? '' : 'fail'}>
                    <Icon name={a.ok ? 'ok' : 'fail'} size={14} /> {a.detail}
                  </li>
                ))}
            </ul>
          )}
          <div className="voice-transcript">
            {v.transcript.map((x: any, i: number) => (
              <div key={i} className={`vt ${x.role}`}>
                <span className="who">{x.role === 'caller' ? 'Caller' : x.role === 'agent' ? 'AI' : 'System'}</span>
                <span>{x.text}</span>
              </div>
            ))}
          </div>
          {v.error && <p className="muted small">Error: {v.error}</p>}
        </div>
      )}
    </Modal>
  );
}

/** Optional outcome filter for the AI call ended workflow trigger. */
export function VoiceOutcomeFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Result">
      <Select value={value} onChange={onChange} placeholder="Any result" options={VOICE_OUTCOMES} />
    </Field>
  );
}
