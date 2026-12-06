import { useState } from 'react';
import { ago, api } from '../api';
import { Badge, Check, CodeBox, Field, Input, Spinner, act, useLoad } from '../ui';
import { SignupLink } from '../referrals';

/** Agency → Integrations: one-way mirror of the CRM into Supabase. */
export function SupabaseMirror() {
  const s = useLoad(() => api.get<any>('/api/agency/supabase'), []);
  const [url, setUrl] = useState<string | null>(null);
  const [key, setKey] = useState('');
  const [showSql, setShowSql] = useState(false);
  if (!s.data) return <Spinner />;
  const v = s.data;
  const st = v.state ?? {};
  const save = async (patch: any) => (await act(() => api.patch('/api/agency/supabase', patch), "Saved")) && (setKey(''), setUrl(null), s.reload());
  return (
    <div className="card" data-tour="supabase">
      <h2>Supabase mirror <SignupLink id="supabase" /></h2>
      <p className="muted small">
        Continuously sync projects, contacts, deals, tasks, invoices, and documents to your Supabase instance (tables <code>ghl_*</code>) so other projects and Supabase MCP can access them. Changes sync every 10 minutes; a full sync, including deletions, runs overnight.
      </p>
      <div className="grid2">
        <Field label="Supabase URL">
          <Input value={url ?? v.url} onChange={setUrl} placeholder="https://db.example.com" />
        </Field>
        <Field label="Service role key" hint="Supabase → Settings → API (stored encrypted here)">
          <Input type="password" value={key} onChange={setKey} placeholder={v.key_set ? '•••••••• (saved)' : ''} autoComplete="off" />
        </Field>
      </div>
      <Check checked={v.enabled} onChange={(enabled) => save({ enabled })} label="Enable sync" />
      <p className="actions">
        <button className="btn" onClick={() => save({ url: url ?? v.url, ...(key ? { service_key: key } : {}), enabled: true })}>
          Save and test
        </button>
        <button className="btn secondary" disabled={!v.enabled} onClick={async () => (await act(() => api.post('/api/agency/supabase/sync', { full: true }), 'Synced')) && s.reload()}>
          Run full sync now
        </button>
        <button className="btn ghost" onClick={() => setShowSql(!showSql)}>
          {showSql ? 'Hide SQL' : 'SQL schema for the tables'}
        </button>
      </p>
      {st.last_run && (
        <p className="small">
          {st.last_error ? <Badge tone="red">Error</Badge> : <Badge tone="green">OK</Badge>} Last sync {ago(st.last_run)}
          {st.last_full ? ` · full sync ${ago(st.last_full)}` : ''}
          {st.last_error ? <span style={{ color: 'var(--red)' }}> · {st.last_error}</span> : ''}
          {st.counts && !st.last_error && (
            <span className="muted">
              {' · '}
              {Object.entries(st.counts)
                .map(([k, n]) => `${String(k).replace('ghl_', '')} ${n}`)
                .join(', ')}
            </span>
          )}
        </p>
      )}
      {showSql && (
        <>
          <p className="muted small">Run once in the Supabase SQL editor (or use Supabase MCP “apply_migration”):</p>
          <CodeBox text={v.sql} />
        </>
      )}
    </div>
  );
}
