import { api } from '../api';
import { Field, MergeHint, Select, Textarea, useLoad } from '../ui';

/** Workflow step „KI-Agent ausführen“ (agent_run): agent, task with placeholders, where the answer goes. */
export function AgentStep({ step, set, customFields }: { step: any; set: (p: any) => void; customFields: any[] }) {
  const agents = useLoad(() => api.get<any[]>('/api/agents?usable=automation'), []);
  const target = step.target ?? 'log';
  return (
    <>
      <Field label="Agent" hint="Runs with the creator’s permissions and stays in this sub-account.">
        <Select value={step.agent_id} onChange={(v) => set({ agent_id: v })} placeholder="choose…" options={(agents.data ?? []).map((a) => [a.id, `${a.emoji} ${a.name}`] as [string, string])} />
      </Field>
      <Field label="Task" hint="The agent automatically receives the contact and trigger event.">
        <Textarea value={step.prompt} onChange={(v) => set({ prompt: v })} rows={5} placeholder="e.g. Research {{contact.first_name}}’s company and create a task for sales." />
      </Field>
      <MergeHint />
      <Field label="Agent response">
        <Select
          value={target}
          onChange={(v) => set({ target: v })}
          options={[
            ['log', 'Workflow log only'],
            ['note', 'Add as a contact note'],
            ['field', 'Write to a custom field'],
          ]}
        />
      </Field>
      {target === 'field' && (
        <Field label="Field">
          <Select value={step.field} onChange={(v) => set({ field: v })} placeholder="choose…" options={customFields.map((f: any) => [`custom.${f.key}`, f.label] as [string, string])} />
        </Field>
      )}
      <p className="muted small">The agent does not execute actions that need approval (for example, sending messages in Ask before changes mode). They appear under AI agents → Approvals. Usage counts toward the monthly limit.</p>
    </>
  );
}
