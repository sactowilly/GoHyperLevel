import { useEffect, useState } from 'react';
import { api } from '../api';
import { Icon } from '../icons';
import { Badge, Field, Input, Select, Spinner, act, confirmAsk, toast, useLoad } from '../ui';
import { SignupLink } from '../referrals';

/**
 * AI provider for the AI assistant: Anthropic (Claude) or OpenAI (GPT), per sub-account with an agency
 * default. The OpenAI key is stored sealed and never shown again; the model can be picked or typed in.
 */

const CUSTOM = '__custom';

function ModelPicker({ value, onChange, models, fallback }: { value: string; onChange: (v: string) => void; models: { id: string; label: string }[]; fallback: string }) {
  const known = !value || models.some((m) => m.id === value);
  const [forced, setForced] = useState(false);
  const custom = forced || !known;
  return (
    <>
      <Select
        value={custom ? CUSTOM : value}
        onChange={(v) => {
          setForced(v === CUSTOM);
          if (v !== CUSTOM) onChange(v);
        }}
        options={[['', `Default (${fallback})`], ...models.map((m) => [m.id, m.label] as [string, string]), [CUSTOM, 'Other model (enter ID) …']]}
      />
      {custom && <Input value={value} onChange={onChange} placeholder="Model ID, e.g. gpt-5" style={{ marginTop: 6 }} />}
    </>
  );
}

function OpenAiKeyField({ info, keyValue, setKey, onClear }: { info: any; keyValue: string; setKey: (v: string) => void; onClear: () => void }) {
  const [edit, setEdit] = useState(false);
  const source: Record<string, string> = { agency: 'agency key', server: 'server key (PGHL_OPENAI_API_KEY)' };
  return (
    <Field
      label="OpenAI API key"
      tour="ai-openai-key"
      hint={
        <>
          Get one at <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer">platform.openai.com → API keys</a>. The key is encrypted and never shown again; charges go to your OpenAI account. <SignupLink id="openai" />
        </>
      }
    >
      {info.key_set && !edit ? (
        <div className="row" style={{ alignItems: 'center' }}>
          <Badge tone="green">Saved {info.key_hint}</Badge>
          <button className="btn small secondary" onClick={() => setEdit(true)}>
            Replace
          </button>
          <button className="btn small secondary" onClick={() => confirmAsk('Remove the OpenAI key?') && onClear()}>
            Remove
          </button>
        </div>
      ) : (
        <>
          <Input type="password" autoComplete="off" value={keyValue} onChange={setKey} placeholder={info.key_source && info.key_source !== 'account' ? `blank = ${source[info.key_source]}` : 'sk-…'} />
          {!info.key_set && info.key_source && info.key_source !== 'account' && <small className="muted">If you do not enter a key, the {source[info.key_source]} will be used.</small>}
        </>
      )}
    </Field>
  );
}

/** Card at the top of Settings → AI assistant → Setup. */
export function AiProviderCard({ onChange, onPick, onDraft, version = 0 }: { onChange: () => void; onPick?: (provider: 'anthropic' | 'openai') => void; onDraft?: (body: Record<string, string> | null) => void; version?: number }) {
  const p = useLoad(() => api.get<any>('/api/ai/provider'), [version]);
  const [provider, setProvider] = useState('');
  const [model, setModel] = useState('');
  const [key, setKey] = useState('');
  useEffect(() => {
    if (p.data) (setProvider(p.data.provider), setModel(p.data.openai.model), setKey(''));
  }, [p.data]);
  // Unsaved changes go along with the page's main „Speichern“ too.
  const dirty = !!p.data && (provider !== p.data.provider || model !== p.data.openai.model || !!key.trim());
  useEffect(() => {
    onDraft?.(dirty ? { provider, openai_model: model, ...(key.trim() ? { openai_key: key.trim() } : {}) } : null);
  }, [dirty, provider, model, key]);
  // The settings below follow the provider picked here, saved or not.
  const effective = p.data ? provider || p.data.agency_default : null;
  useEffect(() => {
    if (effective) onPick?.(effective);
  }, [effective]);
  if (!p.data) return <Spinner />;
  const d = p.data;
  const label = (id: string) => d.providers.find((x: any) => x.id === id)?.label ?? id;
  const save = async (extra: any = {}) => {
    const r = await act(() => api.put('/api/ai/provider', { provider, openai_model: model, ...(key.trim() ? { openai_key: key.trim() } : {}), ...extra }), "Saved");
    if (r) (p.setData(r), setKey(''), onChange());
  };
  return (
    <div className="ai-provider" data-tour="ai-provider">
      {d.routed && (
        <p className="card small" style={{ background: 'var(--brand-soft)' }}>
          Quick AI text is currently routed through <strong>{d.routed.label}{d.routed.model ? ` · ${d.routed.model}` : ''}</strong> (Settings → AI providers → “Which model for what?”). The choice here applies again when that routing rule is removed.
        </p>
      )}
      <Field label="AI provider" hint={`“Use agency default” follows the agency setting (currently: ${label(d.agency_default)}). Suggestions, chat, workflows, voice agent, video repurposing, and app dictation all use this provider.`}>
        <Select value={provider} onChange={setProvider} options={[['', `Use agency default (${label(d.agency_default)})`], ['anthropic', 'Anthropic (Claude)'], ['openai', 'OpenAI (GPT)']]} />
      </Field>
      {effective === 'openai' && (
        <div className="grid2">
          <OpenAiKeyField info={d.openai} keyValue={key} setKey={setKey} onClear={() => save({ openai_key: null })} />
          <Field label="OpenAI model" tour="ai-openai-model" hint="GPT-5 mini is enough for most uses. You can enter any model ID, including fine-tuned models.">
            <ModelPicker value={model} onChange={setModel} models={d.openai.models} fallback={d.openai.default_model} />
          </Field>
        </div>
      )}
      <div className="row">
        <button className="btn secondary" onClick={() => save()}>
          Save provider
        </button>
        {effective === 'openai' && (
          <button
            className="btn secondary"
            disabled={!key.trim() && !d.openai.key_source}
            onClick={async () => {
              const r = await act(() => api.post('/api/ai/provider/test', { openai_key: key.trim() || undefined, model: model || undefined }));
              if (r) toast(`Connection successful — ${r.model} is available`);
            }}
          >
            Test OpenAI
          </button>
        )}
      </div>
      <hr />
    </div>
  );
}

/** Agency default (agency → KI-Werkzeuge). */
export function AgencyAiProvider() {
  const p = useLoad(() => api.get<any>('/api/agency/ai-provider'), []);
  const [provider, setProvider] = useState('anthropic');
  const [model, setModel] = useState('');
  const [key, setKey] = useState('');
  useEffect(() => {
    if (p.data) (setProvider(p.data.provider), setModel(p.data.openai.model));
  }, [p.data]);
  if (!p.data) return <Spinner />;
  const save = async (extra: any = {}) => {
    const r = await act(() => api.put('/api/agency/ai-provider', { provider, openai_model: model, ...(key.trim() ? { openai_key: key.trim() } : {}), ...extra }), "Saved");
    if (r) (p.setData(r), setKey(''));
  };
  return (
    <div className="card" data-tour="ai-provider-agency">
      <h2>
        <Icon name="ai" size={18} /> AI provider (default for all sub-accounts)
      </h2>
      <p className="muted small">Used by each sub-account’s AI assistant unless it has selected a provider under Settings → AI assistant. An agency OpenAI key is shared, while limits and logs remain separate for each sub-account.</p>
      <Field label="Provider">
        <Select value={provider} onChange={setProvider} options={[['anthropic', 'Anthropic (Claude)'], ['openai', 'OpenAI (GPT)']]} />
      </Field>
      {provider === 'openai' && (
        <>
          <OpenAiKeyField info={p.data.openai} keyValue={key} setKey={setKey} onClear={() => save({ openai_key: null })} />
          <Field label="OpenAI-Modell">
            <ModelPicker value={model} onChange={setModel} models={p.data.openai.models} fallback="gpt-5-mini" />
          </Field>
        </>
      )}
      <div className="row">
        <button className="btn" onClick={() => save()}>
          Save
        </button>
        {provider === 'openai' && (
        <button
          className="btn secondary"
          disabled={!key.trim() && !p.data.openai.key_source}
          onClick={async () => {
            const r = await act(() => api.post('/api/agency/ai-provider/test', { openai_key: key.trim() || undefined, model: model || undefined }));
            if (r) toast(`Connection successful — ${r.model} is available`);
          }}
        >
          Test OpenAI
        </button>
        )}
      </div>
    </div>
  );
}
