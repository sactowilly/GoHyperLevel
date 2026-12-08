import { useEffect, useState } from 'react';
import { api, dt } from '../api';
import { ICONS, Icon, type IconName } from '../icons';
import { Badge, Check, CodeBox, Empty, Field, Input, MergeHint, Select, Spinner, Textarea, act, confirmAsk, toast, toastError, useLoad } from '../ui';
import { SignupLink } from '../referrals';

/**
 * Apps → Direct connections: native connectors without Composio (Slack/Discord webhooks, Notion
 * token, Google Sheets via the agency's Google OAuth app) and their workflow step editors.
 */

type Json = Record<string, any>;
const MASK = '••••••';
const iconOf = (name: string): IconName => (name in ICONS ? (name as IconName) : 'channels');

export function DirectConnectors() {
  const list = useLoad(() => api.get<Json[]>('/api/connectors'), []);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const st = q.get('sheets');
    if (!st) return;
    if (st === 'ok') toast('Google Sheets connected');
    else toastError(q.get('msg') || 'Connection failed');
    history.replaceState(null, '', location.pathname);
  }, []);
  if (list.error) return <Empty>{list.error}</Empty>;
  if (!list.data) return <Spinner />;
  return (
    <div className="cx" data-tour="apps-direct">
      <p className="muted">Simple connections without Composio: send notifications to Slack and Discord, add notes to Notion, and sync contacts with Google Sheets. Credentials are encrypted and never shown again.</p>
      <div className="cx-direct">
        {list.data.map((c) => (c.custom ? c.key === 'google_sheets' ? <SheetsPanel key={c.key} def={c} /> : null : <ConnectorCard key={c.key} def={c} onChange={list.reload} />))}
      </div>
    </div>
  );
}

function ConnectorCard({ def, onChange }: { def: Json; onChange: () => void }) {
  const [values, setValues] = useState<Json>(def.values);
  const [busy, setBusy] = useState(false);
  useEffect(() => setValues(def.values), [def]);
  const dirty = JSON.stringify(values) !== JSON.stringify(def.values);
  const tone = !def.configured ? 'gray' : def.last_ok === false ? 'red' : def.last_ok ? 'green' : 'blue';
  const label = !def.configured ? "not set up" : def.last_ok === false ? 'Test failed' : def.last_ok ? 'Connected' : 'Saved';
  return (
    <div className="card cx-conn-card" data-tour={`connector-${def.key}`}>
      <div className="cx-tk-head">
        <span className="integ-ico">
          <Icon name={iconOf(def.icon)} size={18} />
        </span>
        <div className="cx-tk-title">
          <strong>{def.name}</strong>
          <span className="muted small">{def.category} <SignupLink id={def.key} /></span>
        </div>
        <Badge tone={tone as any}>{label}</Badge>
      </div>
      <p className="small">{def.description}</p>
      {def.fields.map((f: Json) => (
        <Field key={f.key} label={`${f.label}${f.required ? ' *' : ''}`} hint={f.help || undefined}>
          <Input
            type={f.secret ? 'password' : 'text'}
            value={values[f.key] === MASK ? '' : values[f.key]}
            placeholder={values[f.key] === MASK ? '•••••••• (saved)' : f.placeholder}
            onChange={(v) => setValues({ ...values, [f.key]: v || (def.values[f.key] === MASK ? MASK : '') })}
            autoComplete="off"
          />
        </Field>
      ))}
      <div className="row" style={{ gap: 6 }}>
        <button className="btn small" disabled={!dirty || busy} onClick={async () => (await act(() => api.put(`/api/connectors/${def.key}`, { values }), "Saved")) && onChange()}>
          Save
        </button>
        {def.configured && def.can_test && (
          <button
            className="btn small secondary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await act(() => api.post(`/api/connectors/${def.key}/test`), 'Test passed');
              setBusy(false);
              onChange();
            }}
          >
            Test connection
          </button>
        )}
        {def.configured && (
          <button className="btn small ghost" onClick={async () => confirmAsk(`Remove ${def.name}? Workflow steps that use it will fail.`) && (await act(() => api.del(`/api/connectors/${def.key}`), "Removed")) && onChange()}>
            Remove
          </button>
        )}
      </div>
      {def.last_test_at && (
        <p className="muted small">
          Last test {dt(def.last_test_at)}: {def.last_result}
        </p>
      )}
      {def.steps.length > 0 && <p className="muted small">In workflows: {def.steps.map((a: string) => `“${a}”`).join(', ')}</p>}
    </div>
  );
}

function SheetsPanel({ def }: { def: Json }) {
  const s = useLoad(() => api.get<Json>('/api/sheets'), []);
  const [tag, setTag] = useState('');
  const [target, setTarget] = useState('');
  const [src, setSrc] = useState('');
  const [sheet, setSheet] = useState('');
  const [importTag, setImportTag] = useState('');
  const [runWf, setRunWf] = useState(false);
  const [dry, setDry] = useState<Json | null>(null);
  const [busy, setBusy] = useState('');
  if (!s.data) return <Spinner />;
  const v = s.data;
  const run = async (key: string, fn: () => Promise<any>, ok?: string) => {
    setBusy(key);
    const r = await act(fn, ok);
    setBusy('');
    return r;
  };
  return (
    <div className="card cx-conn-card" data-tour="connector-google_sheets">
      <div className="cx-tk-head">
        <span className="integ-ico">
          <Icon name="csv" size={18} />
        </span>
        <div className="cx-tk-title">
          <strong>{def.name}</strong>
          <span className="muted small">{def.category} <SignupLink id="google_workspace" /></span>
        </div>
        {v.connected ? <Badge tone="green">connected</Badge> : v.oauth_ready ? <Badge tone="blue">ready</Badge> : <Badge>OAuth app missing</Badge>}
      </div>
      <p className="small">{def.description}</p>
      {!v.oauth_ready ? (
        <>
          <p className="muted small">Configure the agency’s Google OAuth app under Agency → Integrations → Setup, enable the Google Sheets API, and add this redirect URI:</p>
          <CodeBox text={v.redirect_uri} />
        </>
      ) : !v.connected ? (
        <>
          <p className="muted small">
            One-time setup: add the redirect URI <code>{v.redirect_uri}</code> to the agency’s Google OAuth app and enable the Google Sheets API.
          </p>
          <button
            className="btn"
            onClick={async () => {
              const r = await act(() => api.post<{ url: string }>('/api/sheets/connect'));
              if (r?.url) location.href = r.url;
            }}
          >
            Connect with Google
          </button>
        </>
      ) : (
        <>
          <p className="small">
            Account: <strong>{v.account_email || 'Google'}</strong>{' '}
            <button className="btn small ghost" onClick={async () => confirmAsk('Disconnect Google Sheets?') && (await act(() => api.del('/api/sheets'), "Disconnected")) && s.reload()}>
              Disconnect
            </button>
          </p>
          <h4 className="integ-h">Export</h4>
          <div className="grid2">
            <Field label="Only contacts with this tag (optional)">
              <Input value={tag} onChange={setTag} />
            </Field>
            <Field label="Add to an existing spreadsheet (optional)" hint="Paste a link; a new sheet tab will be added.">
              <Input value={target} onChange={setTarget} placeholder="https://docs.google.com/spreadsheets/d/…" />
            </Field>
          </div>
          <button className="btn small" disabled={!!busy} onClick={async () => (await run('export', () => api.post('/api/sheets/export', { tag, spreadsheet: target }), 'Exported')) && s.reload()}>
            {busy === 'export' ? 'Exporting …' : 'Export contacts'}
          </button>
          {v.last_export?.url && (
            <p className="muted small">
              Last exported {dt(v.last_export.at)}: {v.last_export.rows} contacts →{' '}
              <a href={v.last_export.url} target="_blank" rel="noopener">
                Open spreadsheet <Icon name="external" size={12} />
              </a>
            </p>
          )}
          <h4 className="integ-h">Import</h4>
          <Field label="Spreadsheet (link or ID)" hint="The first row must contain column names: email, first name, last name, phone, company, tags, or custom field names.">
            <Input value={src} onChange={(x) => (setSrc(x), setDry(null))} placeholder="https://docs.google.com/spreadsheets/d/…" />
          </Field>
          <div className="grid2">
            <Field label="Sheet tab (optional)">
              <Input value={sheet} onChange={setSheet} placeholder="first sheet" />
            </Field>
            <Field label="Tag for imported contacts (optional)">
              <Input value={importTag} onChange={setImportTag} />
            </Field>
          </div>
          <Check checked={runWf} onChange={setRunWf} label="Run workflows for new or updated contacts" />
          <div className="row" style={{ gap: 6, marginTop: 6 }}>
            <button className="btn small secondary" disabled={!src || !!busy} onClick={async () => setDry((await run('dry', () => api.post('/api/sheets/import', { spreadsheet: src, sheet, dry_run: true }))) ?? null)}>
              Dry run
            </button>
            <button className="btn small" disabled={!src || !!busy} onClick={async () => (await run('import', () => api.post('/api/sheets/import', { spreadsheet: src, sheet, tag: importTag, trigger_workflows: runWf }), "Imported")) && (setDry(null), s.reload())}>
              Import
            </button>
          </div>
          {dry && (
            <p className="small">
              {dry.rows} contacts found{dry.skipped ? `, ${dry.skipped} rows without email or phone` : ''}. Columns: {dry.columns.map((c: Json) => `${c.header} → ${c.field ?? '–'}`).join(', ')}
            </p>
          )}
          {v.last_import?.at && (
            <p className="muted small">
              Last imported {dt(v.last_import.at)}: {v.last_import.created} new, {v.last_import.updated} updated{v.last_import.skipped ? `, ${v.last_import.skipped} skipped` : ''}.
            </p>
          )}
        </>
      )}
    </div>
  );
}

// --- workflow step editors ------------------------------------------------------------------------------

function useConnectors() {
  return useLoad(() => api.get<Json[]>('/api/connectors').catch(() => [] as Json[]), []).data;
}

/** Step "Notify Slack/Discord". */
export function ChatNotifyStep({ step, set }: { step: Json; set: (p: Json) => void }) {
  const list = useConnectors();
  const service = step.service === 'discord' ? 'discord' : 'slack';
  const ready = list?.find((c) => c.key === service)?.configured;
  return (
    <>
      <Field label="Service">
        <Select value={service} onChange={(v) => set({ service: v })} options={[['slack', 'Slack'], ['discord', 'Discord']]} />
      </Field>
      {list && !ready && !step.webhook_url && <p className="small" style={{ color: 'var(--yellow)' }}>{service === 'slack' ? 'Slack' : 'Discord'} is not set up yet: Apps → Direct connections.</p>}
      <Field label="Heading (optional)">
        <Input value={step.title} onChange={(v) => set({ title: v })} placeholder="New lead" />
      </Field>
      <Field label="Text">
        <Textarea value={step.text} onChange={(v) => set({ text: v })} rows={4} placeholder="{{contact.name}} ({{contact.email}}) submitted the form." />
      </Field>
      <MergeHint />
      <Field label="Different channel (optional)" hint="Another webhook URL for the same service, used by this workflow.">
        <Input value={step.webhook_url} onChange={(v) => set({ webhook_url: v })} placeholder={service === 'slack' ? 'https://hooks.slack.com/services/…' : 'https://discord.com/api/webhooks/…'} />
      </Field>
    </>
  );
}

/** Step "Add to a Notion page". */
export function NotionStep({ step, set }: { step: Json; set: (p: Json) => void }) {
  const list = useConnectors();
  const ready = list?.find((c) => c.key === 'notion')?.configured;
  return (
    <>
      {list && !ready && <p className="small" style={{ color: 'var(--yellow)' }}>Notion is not set up yet: Apps → Direct connections.</p>}
      <Field label="Heading (optional)">
        <Input value={step.heading} onChange={(v) => set({ heading: v })} placeholder="Lead {{contact.name}}" />
      </Field>
      <Field label="Text" hint="Separate paragraphs with a blank line. Lines starting with “- ” become bullets.">
        <Textarea value={step.text} onChange={(v) => set({ text: v })} rows={5} />
      </Field>
      <MergeHint />
      <Field label="Different page (optional)" hint="Link or ID; otherwise the default page is used. The page must be shared with the integration.">
        <Input value={step.page_id} onChange={(v) => set({ page_id: v })} placeholder="https://www.notion.so/…" />
      </Field>
    </>
  );
}
