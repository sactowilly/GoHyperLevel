import { api } from '../api';
import { Field, Input, Link, MergeHint, Select, useLoad } from '../ui';
import { NAMES } from './shared';

interface Action {
  plugin: string;
  plugin_name: string;
  action: string;
  label: string;
  fields: { key: string; label?: string; type?: string }[];
}

/** Workflow step "Plugin action": runs an automation step that a plugin (enabled for the whole sub-account) provides. */
export function PluginActionStep({ step, set }: { step: any; set: (p: any) => void }) {
  const l = useLoad(() => api.get<Action[]>('/api/plugins/actions').catch(() => [] as Action[]), []);
  const actions = l.data ?? [];
  const cur = actions.find((a) => a.plugin === step.plugin && a.action === step.action);
  const input: Record<string, string> = step.input && typeof step.input === 'object' ? step.input : {};
  const key = step.plugin && step.action ? `${step.plugin}::${step.action}` : '';
  return (
    <>
      {l.data && !actions.length && (
        <p className="muted small">
          No plugin with workflow actions is enabled for this sub-account yet. Find one in <Link to="werkstatt">{NAMES.werkstatt}</Link> or the <Link to="marktplatz">{NAMES.marktplatz}</Link>.
        </p>
      )}
      <Field label="Plugin action" hint="Only plugins enabled for the entire sub-account can run here; private plugins are excluded.">
        <Select
          value={key}
          onChange={(v) => {
            const [plugin, action] = v.split('::');
            set({ plugin, action, input: {} });
          }}
          options={actions.map((a) => [`${a.plugin}::${a.action}`, `${a.plugin_name}: ${a.label}`] as [string, string])}
          placeholder="Choose an action"
        />
      </Field>
      {cur?.fields.map((f) => (
        <Field key={f.key} label={f.label ?? f.key}>
          <Input value={input[f.key] ?? ''} onChange={(v) => set({ input: { ...input, [f.key]: v } })} />
        </Field>
      ))}
      {cur && <MergeHint />}
    </>
  );
}
