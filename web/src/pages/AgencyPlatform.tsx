import { useState } from 'react';
import { api, dt } from '../api';
import { useSession } from '../session';
import { Badge, CodeBox, Empty, Field, Input, Modal, Select, Spinner, act, confirmAsk, navigate, useLoad } from '../ui';
import { MoreFields } from '../areas/fields';
import { SignupLink } from '../referrals';

const VIA: Record<string, [string, any]> = { session: ['Sign-in', 'gray'], api_key: ['API key', 'blue'], agency_key: ['Agency key', 'purple'], mcp: ['MCP / AI', 'purple'], app: ['App', 'green'], public: ['Public', 'gray'], system: ['System', 'gray'] };

export function ApiAndMcp() {
  const keys = useLoad(() => api.get<any[]>('/api/agency/api-keys'), []);
  const [name, setName] = useState('Claude');
  const [scope, setScope] = useState('write');
  const [created, setCreated] = useState<any>(null);
  const base = location.origin;
  return (
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <div className="card" style={{ flex: '1 1 380px' }} data-tour="agency-keys">
        <h2>Agency API keys</h2>
        <p className="muted small">These keys apply to all projects (select a sub-account with <code>x-location-id</code>). Use them with the REST API and MCP server. They cannot manage users or other keys.</p>
        <div className="grid2">
          <Field label="Name">
            <Input value={name} onChange={setName} />
          </Field>
          <Field label="Permissions">
            <Select value={scope} onChange={setScope} options={[['write', 'Read and write'], ['read', "Read only"]]} />
          </Field>
        </div>
        <button
          className="btn"
          onClick={async () => {
            const r = await act(() => api.post('/api/agency/api-keys', { name, scope }));
            if (r) (setCreated(r), keys.reload());
          }}
        >
          Create key
        </button>
        {!keys.data ? (
          <Spinner />
        ) : keys.data.length ? (
          <table className="t" style={{ marginTop: 14 }}>
            <tbody>
              {keys.data.map((k) => (
                <tr key={k.id}>
                  <td>
                    <strong>{k.name}</strong> <Badge tone={k.scope === 'read' ? 'gray' : 'purple'}>{k.scope === 'read' ? 'read' : 'write'}</Badge>
                    <div className="muted small">
                      {k.prefix}… · last used {k.last_used_at ? dt(k.last_used_at) : 'never'}
                    </div>
                  </td>
                  <td className="actions">
                    <button className="btn small ghost" onClick={async () => confirmAsk(`Revoke key “${k.name}”?`) && (await act(() => api.del(`/api/agency/api-keys/${k.id}`))) && keys.reload()}>
                      Revoke
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>No API keys yet.</Empty>
        )}
      </div>
      <div className="card" style={{ flex: '2 1 480px' }} data-tour="agency-mcp">
        <h2>MCP server (for Claude and other AI assistants)</h2>
        <p className="muted small">27 tools for projects, profiles, contacts, pipelines, deals, tasks, inbox, email import, social posts, and audit logs. Every change is recorded in the audit log (“MCP / AI”).</p>
        <Field label="Address">
          <CodeBox text={`${base}/mcp`} />
        </Field>
        <Field label="Claude Code (Terminal)">
          <CodeBox text={`claude mcp add --transport http ghl ${base}/mcp --header "Authorization: Bearer pghla_…"`} />
        </Field>
        <MoreFields id="agency-mcp-clients" label="Claude Desktop (JSON) and REST API">
          <Field label="Claude Desktop / andere (claude_desktop_config.json)">
            <CodeBox text={JSON.stringify({ mcpServers: { ghl: { command: 'npx', args: ['-y', 'mcp-remote', `${base}/mcp`, '--header', 'Authorization: Bearer pghla_…'] } } }, null, 2)} />
          </Field>
          <Field label="REST-API">
            <CodeBox text={`curl -H "Authorization: Bearer pghla_…" -H "x-location-id: <projekt-id>" ${base}/api/contacts`} />
          </Field>
        </MoreFields>
      </div>
      {created && (
        <Modal title="New key – copy it now" onClose={() => setCreated(null)}>
          <p>This key will only be shown once.</p>
          <CodeBox text={created.key} />
          <Field label="Claude Code">
            <CodeBox text={`claude mcp add --transport http ghl ${created.mcp_url} --header "Authorization: Bearer ${created.key}"`} />
          </Field>
        </Modal>
      )}
    </div>
  );
}

export function AuditLog() {
  const [q, setQ] = useState('');
  const [via, setVia] = useState('');
  const log = useLoad(() => api.get<any[]>(`/api/admin/audit?limit=200&q=${encodeURIComponent(q)}&via=${via}`), [q, via]);
  return (
    <>
      <div className="row" style={{ marginBottom: 12, maxWidth: 640 }} data-tour="audit-filter">
          <Input value={q} onChange={setQ} placeholder="Search by action, person, or text…" />
        <Select value={via} onChange={setVia} placeholder="All sources" options={Object.entries(VIA).map(([k, [l]]) => [k, l])} />
      </div>
      {!log.data ? (
        <Spinner />
      ) : !log.data.length ? (
        <Empty>No entries found.</Empty>
      ) : (
        <div className="table-wrap" data-tour="audit-list">
          <table className="t audit">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>Was</th>
                <th>Project</th>
                <th>How</th>
              </tr>
            </thead>
            <tbody>
              {log.data.map((e) => (
                <tr key={e.id}>
                  <td className="muted">{dt(e.at)}</td>
                  <td>
                    {e.actor || '–'}
                    <div className="muted small">{e.ip}</div>
                  </td>
                  <td>
                    <code>{e.action}</code>
                    {e.summary && <div className="small">{e.summary}</div>}
                  </td>
                  <td className="small">{e.location ?? '–'}</td>
                  <td>
                    <Badge tone={VIA[e.via]?.[1]}>{VIA[e.via]?.[0] ?? e.via}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function AllTasks() {
  const session = useSession();
  const [project, setProject] = useState('');
  const tasks = useLoad(() => api.get<any[]>('/api/agency/tasks'), []);
  if (!tasks.data) return <Spinner />;
  const projects = [...new Map(tasks.data.map((t) => [t.location_id, t.project])).entries()];
  const shown = tasks.data.filter((t) => !project || t.location_id === project);
  const now = new Date().toISOString();
  const toggle = async (t: any) => {
    const r = await fetch(`/api/tasks/${t.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json', 'x-pghl': '1', 'x-location-id': t.location_id }, body: JSON.stringify({ done: true }) });
    if (r.ok) tasks.reload();
  };
  return (
    <>
      <div className="row" style={{ marginBottom: 12, maxWidth: 420 }}>
        <Select value={project} onChange={setProject} placeholder={`All projects (${tasks.data.length})`} options={projects.map(([id, name]) => [id, name])} />
      </div>
      {!shown.length ? (
        <Empty>No open tasks. Everything is done.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="t">
            <thead>
              <tr>
                <th style={{ width: 40 }}></th>
                <th>Task</th>
                <th>Project</th>
                <th>Due</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((t) => (
                <tr key={t.id}>
                  <td>
                    <input type="checkbox" aria-label="Done" onChange={() => toggle(t)} />
                  </td>
                  <td>
                    <strong>{t.title}</strong>
                    {t.description && <div className="muted small">{String(t.description).slice(0, 140)}</div>}
                  </td>
                  <td>
                    <a
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        session.switchLocation(t.location_id);
                        navigate('tasks');
                      }}
                    >
                      {t.project}
                    </a>
                  </td>
                  <td>{t.due_at ? <Badge tone={t.due_at < now ? 'red' : 'gray'}>{dt(t.due_at)}</Badge> : <span className="muted">–</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

const RULE_FIELDS: [string, string][] = [
  ['domain', 'Domain is'],
  ['address', 'Address is'],
  ['subject', 'Subject contains'],
  ['any', 'Text contains'],
];

export function MailAccounts() {
  const list = useLoad(() => api.get<any[]>('/api/agency/mail-accounts'), []);
  const locs = useLoad(() => api.get<any[]>('/api/agency/projects'), []);
  const [edit, setEdit] = useState<any>(null);
  if (!list.data || !locs.data) return <Spinner />;
  const options = locs.data.map((l: any) => [l.id, l.name] as [string, string]);
  const save = async () => {
    const body = { ...edit };
    const r = await act(() => (edit.id ? api.patch(`/api/agency/mail-accounts/${edit.id}`, body) : api.post('/api/agency/mail-accounts', body)), "Saved");
    if (r) (setEdit(null), list.reload());
  };
  return (
    <div className="card" data-tour="mail-accounts">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Email mailboxes</h2>
        <button className="btn small" onClick={() => setEdit({ name: 'Gmail', host: 'imap.gmail.com', port: 993, secure: true, username: '', password: '', rules: [], default_location_id: '' })}>
          + Add mailbox
        </button>
      </div>
      <p className="muted small">Reads the inbox, sent mail, and drafts every 5 minutes (IMAP), then assigns messages to projects using rules. Messages without a matching rule are ignored unless you choose a default project. Gmail: create an app password at myaccount.google.com → Security → App passwords. <SignupLink id="google_workspace" /></p>
      {!list.data.length ? (
        <Empty>No mailbox connected yet.</Empty>
      ) : (
        <table className="t">
          <tbody>
            {list.data.map((a) => (
              <tr key={a.id}>
                <td>
                  <strong>{a.name}</strong> <span className="muted small">{a.username}</span>
                  <div className="muted small">
                    {a.rules.length} rules · {a.last_sync_at ? `last synced ${dt(a.last_sync_at)}` : 'never synced'}
                    {a.last_result ? ` · ${a.last_result.created} new` : ''}
                  </div>
                  {a.last_error && <div className="small" style={{ color: 'var(--red)' }}>{a.last_error}</div>}
                </td>
                <td className="actions">
                  <button className="btn small secondary" onClick={async () => (await act(() => api.post(`/api/agency/mail-accounts/${a.id}/sync`), 'Synced')) && list.reload()}>
                    Sync now
                  </button>
                  <button className="btn small secondary" onClick={() => setEdit({ ...a, password: '' })}>
                    Edit
                  </button>
                  <button className="btn small ghost" onClick={async () => confirmAsk(`Remove mailbox “${a.name}”? Imported messages will be kept.`) && (await act(() => api.del(`/api/agency/mail-accounts/${a.id}`))) && list.reload()}>
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {edit && (
        <Modal title={edit.id ? `Mailbox: ${edit.name}` : 'Connect a mailbox'} onClose={() => setEdit(null)} wide footer={<button className="btn" onClick={save}>Save</button>}>
          <div className="grid2">
            <Field label="Name">
              <Input value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} />
            </Field>
            <Field label="IMAP server">
              <Input value={edit.host} onChange={(v) => setEdit({ ...edit, host: v })} />
            </Field>
            <Field label="Username / email">
              <Input value={edit.username} onChange={(v) => setEdit({ ...edit, username: v })} autoComplete="off" />
            </Field>
          <Field label={edit.id ? 'Password (leave blank to keep current)' : 'Password / app password'}>
              <Input type="password" value={edit.password} onChange={(v) => setEdit({ ...edit, password: v })} autoComplete="new-password" />
            </Field>
          </div>
          <Field label="Default project (for messages without a matching rule)" hint="Leave blank to keep newsletters and other unmatched messages out.">
            <Select value={edit.default_location_id ?? ''} onChange={(v) => setEdit({ ...edit, default_location_id: v })} placeholder="– none (rules only) –" options={options} />
          </Field>
          <Field label="Rules (first match wins)">
            {edit.rules.map((r: any, i: number) => (
              <div key={i} className="list-row" style={{ gridTemplateColumns: '160px minmax(0,1fr) minmax(0,1fr) auto' }}>
                <Select value={r.field} onChange={(v) => setEdit({ ...edit, rules: edit.rules.map((x: any, j: number) => (j === i ? { ...x, field: v } : x)) })} options={RULE_FIELDS} />
                <Input value={r.value} onChange={(v) => setEdit({ ...edit, rules: edit.rules.map((x: any, j: number) => (j === i ? { ...x, value: v } : x)) })} placeholder="e.g. partner-company.com" />
                <Select value={r.location_id} onChange={(v) => setEdit({ ...edit, rules: edit.rules.map((x: any, j: number) => (j === i ? { ...x, location_id: v } : x)) })} placeholder="→ Project" options={options} />
                <button className="btn small ghost" aria-label="Remove rule" onClick={() => setEdit({ ...edit, rules: edit.rules.filter((_: any, j: number) => j !== i) })}>
                  ✕
                </button>
              </div>
            ))}
            <button className="btn small secondary" onClick={() => setEdit({ ...edit, rules: [...edit.rules, { field: 'domain', value: '', location_id: options[0]?.[0] ?? '' }] })}>
              + Rule
            </button>
          </Field>
        </Modal>
      )}
    </div>
  );
}
