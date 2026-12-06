import { useState } from 'react';
import { ago, api, dt } from '../api';
import { Badge, Check, Copy, Field, Input, Select, Spinner, act, confirmAsk, useLoad } from '../ui';
import { SignupLink } from '../referrals';

const MODES: Record<string, [string, string][]> = {
  sections: [
    ['auto', 'Create a section automatically'],
    ['existing', 'Choose an existing section…'],
    ['off', 'Do not sync'],
  ],
  projects: [
    ['auto', 'Create a project automatically'],
    ['existing', 'Choose an existing project…'],
    ['off', 'Do not sync'],
  ],
};
const COUNT_LABELS: [string, string][] = [
  ['created', 'new in Todoist'],
  ['pushed', 'updated in Todoist'],
  ['deleted', 'deleted in Todoist'],
  ['imported', 'imported from Todoist'],
  ['pulled', 'updated from Todoist'],
  ['closed_here', 'completed here'],
  ['conflicts', "Conflicts"],
  ['errors', "Error"],
];
const LEVEL_TONE: Record<string, 'gray' | 'yellow' | 'red' | 'purple'> = { info: 'gray', warn: 'yellow', error: 'red', conflict: 'purple' };
const LEVEL_LABEL: Record<string, string> = { info: 'Info', warn: "Note", error: "Error", conflict: "Conflict" };
const LOAD = '__load';

type Pick = { id: string; name: string; inbox?: boolean };

/** Agency → Integrationen: two-way task sync with the owner's personal Todoist. */
export function TodoistSync() {
  const s = useLoad(() => api.get<any>('/api/agency/todoist'), []);
  const [token, setToken] = useState('');
  const [parent, setParent] = useState<string | null>(null);
  const [secret, setSecret] = useState('');
  const [picking, setPicking] = useState<Record<string, boolean>>({});
  const [projects, setProjects] = useState<Pick[] | null>(null);
  const [sections, setSections] = useState<Pick[] | null>(null);
  const [busy, setBusy] = useState(false);
  if (!s.data) return <Spinner />;
  const v = s.data;
  const st = v.state ?? {};
  const bySections = v.layout === 'sections';
  const save = async (patch: any, ok = "Saved") => {
    const r = await act(() => api.patch('/api/agency/todoist', patch), ok);
    if (r) s.setData(r);
    return r;
  };
  const loadProjects = async () => {
    if (projects) return;
    const list = await act(() => api.get<Pick[]>('/api/agency/todoist/projects'));
    if (list) setProjects(list);
  };
  const loadSections = async () => {
    const list = await act(() => api.get<Pick[]>('/api/agency/todoist/sections'));
    if (list) setSections(list);
  };
  const setMode = async (loc: any, mode: string) => {
    if (mode === 'existing') {
      setPicking({ ...picking, [loc.id]: true });
      return bySections ? loadSections() : loadProjects();
    }
    setPicking({ ...picking, [loc.id]: false });
    const r = await act(() => api.put(`/api/agency/todoist/mapping/${loc.id}`, { mode }), "Saved");
    if (r) s.setData(r);
  };
  const pickExisting = async (loc: any, id: string) => {
    const p = (bySections ? sections : projects)?.find((x) => x.id === id);
    if (!p) return;
    const body = bySections ? { mode: 'existing', section_id: p.id, section_name: p.name } : { mode: 'existing', project_id: p.id, project_name: p.name };
    const r = await act(() => api.put(`/api/agency/todoist/mapping/${loc.id}`, body), 'Zugeordnet');
    if (r) (s.setData(r), setPicking({ ...picking, [loc.id]: false }));
  };
  const pickHome = async (id: string) => {
    if (id === LOAD) return loadProjects();
    const p = projects?.find((x) => x.id === id);
    if (await save(id && p ? { home_project_id: p.id, home_project_name: p.name } : { home_project_id: '' })) setSections(null);
  };
  const setEnabled = async (enabled: boolean) => {
    const toCreate = v.locations.filter((l: any) => l.mode === 'auto' && !l.project_id).length;
    if (enabled && !bySections && toCreate > 1 && !confirmAsk(`This will create up to ${toCreate} new Todoist projects${v.account?.premium === false ? ' — the free plan allows only 5 projects' : ''}. Continue?`)) return;
    await save({ enabled });
  };
  const runNow = async (full: boolean) => {
    setBusy(true);
    const r = await act(() => api.post('/api/agency/todoist/sync', { full }), 'Sync complete');
    setBusy(false);
    s.reload();
    return r;
  };
  const counts = st.counts ? COUNT_LABELS.filter(([k]) => st.counts[k]).map(([k, l]) => `${st.counts[k]} ${l}`) : [];
  const homeOptions: [string, string][] = [
    ['', `Automatic: “${v.parent_name || 'HyperLevel'}”`],
    ...(projects ?? (v.home.picked ? [{ id: v.home.id, name: v.home.name }] : [])).map((p: Pick) => [p.id, p.inbox ? `${p.name} (Inbox)` : p.name] as [string, string]),
    ...(projects ? [] : [[LOAD, 'Choose an existing project…'] as [string, string]]),
  ];
  const targetLabel = (l: any) => {
    if (l.mode === 'off') return '';
    if (bySections) return l.section_id ? `→ ${v.home.name} / ${l.section_name || l.section_id}` : l.mode === 'auto' ? `Section will be created in “${v.home.name}” on the next sync` : '';
    return l.project_id ? `→ ${l.project_name || l.project_id}` : l.mode === 'auto' ? `Project will be created on the next sync${v.parent_name ? ` (under “${v.parent_name}”)` : ''}` : '';
  };
  const pickList = bySections ? sections : projects;

  return (
    <div className="card todoist-card" data-tour="todoist">
      <h2>Todoist <SignupLink id="todoist" /></h2>
      <p className="muted small">
        Sync tasks in both directions with your Todoist account: titles, descriptions (with a link back), due dates, completion, and deletion. By default, HyperLevel creates one project with a section for each sub-account. Changes sync every 3 minutes; a full sync runs once a day. Changes you make here sync within seconds.
      </p>
      <div className="grid2">
        <Field label="Personal API token" hint="Todoist → Settings → Integrations → Developer → copy the API token (stored here encrypted)">
          <Input type="password" value={token} onChange={setToken} placeholder={v.token_set ? `•••••••• ${v.token_hint} (gespeichert)` : ''} autoComplete="off" />
        </Field>
        <div className="todoist-conn">
          {v.token_set && v.account ? (
            <>
              <Badge tone="green">Connected</Badge> <strong>{v.account.name || v.account.email}</strong>
              {v.account.premium === false && <Badge>Free plan</Badge>}
              {v.account.email && v.account.name && <span className="muted small"> · {v.account.email}</span>}
            </>
          ) : (
            <Badge>Not connected</Badge>
          )}
        </div>
      </div>
      <p className="actions">
        <button className="btn" disabled={!token.trim()} onClick={async () => (await save({ token }, "Connected")) && setToken('')}>
          Save and test
        </button>
        {v.token_set && (
          <button
            className="btn ghost"
            onClick={async () => {
              if (!confirmAsk('Disconnect Todoist? Tasks will remain in both systems, but syncing will stop.')) return;
              const r = await act(() => api.del('/api/agency/todoist'), "DisConnected");
              if (r) s.setData(r);
            }}
          >
            Disconnect
          </button>
        )}
      </p>

      {v.token_set && (
        <>
          <Check checked={v.enabled} onChange={setEnabled} label="Sync enabled" />
          {!v.enabled && !bySections && <p className="muted small">With “One project per sub-account,” syncing starts only after you enable it.</p>}
          <div className="grid2" style={{ marginTop: 10 }}>
            <Field
              label="Todoist layout"
              hint={
                bySections ? (
                  'One project with a section for each sub-account — fits the free plan (up to 5 projects, 20 sections per project).'
                ) : (
                  <span className={v.account?.premium === false ? 'todoist-err' : ''}>
                    {v.account?.premium === false ? 'Free plan: up to 5 projects. For more sub-accounts, choose “One project with sections.”' : 'One project per sub-account under a parent project.'}
                  </span>
                )
              }
            >
              <Select value={v.layout} onChange={(layout) => (setPicking({}), save({ layout }))} options={[['sections', 'One project with sections (recommended)'], ['projects', 'One project per sub-account']]} />
            </Field>
            {bySections ? (
              <Field label="Todoist project" hint={v.home.picked ? 'Sections will be created in this project' : v.home.id ? `Created — sections are in “${v.home.name}”` : 'Created on first sync (or an existing project with the same name is used)'}>
                <Select value={v.home.picked ? v.home.id : ''} onChange={pickHome} options={homeOptions} />
              </Field>
            ) : (
              <Field label="Parent project" hint="Automatically created projects go under this project; leave blank for the top level">
                <Input value={parent ?? v.parent_name} onChange={setParent} onBlur={async () => parent !== null && parent !== v.parent_name && (await save({ parent_name: parent })) && setParent(null)} placeholder="HyperLevel" />
              </Field>
            )}
            {bySections && !v.home.picked && (
              <Field label="Project name" hint={v.home.id ? 'A new name renames the project in Todoist' : undefined}>
                <Input value={parent ?? v.parent_name} onChange={setParent} onBlur={async () => parent !== null && parent !== v.parent_name && (await save({ parent_name: parent || 'HyperLevel' })) && setParent(null)} placeholder="HyperLevel" />
              </Field>
            )}
            {bySections && (
              <Field label="Tasks without a section" hint="New tasks in this project that are not in a section">
                <Select value={v.unsectioned_location_id ?? ''} onChange={(id) => save({ unsectioned_location_id: id })} options={[['', 'Ignore'], ...v.locations.map((l: any) => [l.id, `→ ${l.name}`] as [string, string])]} />
              </Field>
            )}
            <Field label="Direction">
              <Select value={v.direction} onChange={(direction) => save({ direction })} options={[['both', 'Both directions'], ['push', 'HyperLevel → Todoist only']]} />
            </Field>
            <Field label="Tasks to sync" hint="Already linked tasks stay linked">
              <Select value={v.scope} onChange={(scope) => save({ scope })} options={[['all', "All tasks"], ['mine', 'Assigned to me only']]} />
            </Field>
            <Field label="Sub-accounts without custom settings">
              <Select value={v.default_mode} onChange={(default_mode) => save({ default_mode })} options={[['auto', bySections ? 'Create section automatically' : 'Create project automatically'], ['off', 'Do not sync']]} />
            </Field>
          </div>
          <Check checked={v.label} onChange={(label) => save({ label })} label={<>Label <code>ghp</code> on tasks created here</>} />

          <h3 className="todoist-h">{bySections ? 'Section per sub-account' : 'Project per sub-account'}</h3>
          <div className="todoist-table">
            <table className="t">
              <thead>
                <tr>
                  <th>Sub-account</th>
                  <th>{bySections ? 'Section in Todoist' : 'Project in Todoist'}</th>
                  <th>Linked</th>
                </tr>
              </thead>
              <tbody>
                {v.locations.map((l: any) => (
                  <tr key={l.id}>
                    <td>
                      <strong>{l.name}</strong>
                    </td>
                    <td>
                      <div className="todoist-map">
                        <Select value={picking[l.id] ? 'existing' : l.mode} onChange={(m) => setMode(l, m)} options={MODES[v.layout] ?? MODES.sections} />
                        {picking[l.id] &&
                          (pickList ? (
                            <Select value="" placeholder={bySections ? 'Choose a section…' : 'Choose a project…'} onChange={(p) => pickExisting(l, p)} options={pickList.map((p) => [p.id, p.inbox ? `${p.name} (Inbox)` : p.name] as [string, string])} />
                          ) : (
                            <span className="muted small">Loading…</span>
                          ))}
                      </div>
                      {!picking[l.id] && targetLabel(l) && <div className="muted small">{targetLabel(l)}</div>}
                    </td>
                    <td>{l.linked ? <Badge tone="blue">{l.linked} linked</Badge> : <span className="muted">–</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {bySections && <p className="muted small">If a task is moved to another section in Todoist, it remains linked to its original sub-account here.</p>}

          <h3 className="todoist-h">Status</h3>
          {st.limit_error && (
            <p className="todoist-limit small">
              <Badge tone="red">Limit</Badge> {st.limit_error}
            </p>
          )}
          <p className="small">
            {st.last_run ? (
              <>
                {st.last_error ? <Badge tone="red">Error</Badge> : <Badge tone="green">ok</Badge>} Last sync {ago(st.last_run)}
                {st.last_full ? ` · full sync ${ago(st.last_full)}` : ''}
                {' · '}
                {v.totals.linked} linked
                {v.totals.pending ? ` · ${v.totals.pending} pending` : ''}
                {v.totals.failed ? ` · ${v.totals.failed} with errors` : ''}
                {st.last_error && <span className="todoist-err"> · {st.last_error}</span>}
              </>
            ) : (
              <span className="muted">Not synced yet.</span>
            )}
          </p>
          {counts.length > 0 && !st.last_error && <p className="muted small">Letzter Lauf: {counts.join(', ')}</p>}
          <p className="actions">
            <button className="btn secondary" disabled={!v.enabled || busy} onClick={() => runNow(false)}>
              {busy ? 'Syncing…' : "Sync now"}
            </button>
            <button className="btn ghost" disabled={!v.enabled || busy} onClick={() => runNow(true)}>
              Run full sync
            </button>
          </p>
          <p className="muted small">
            Tasks deleted in Todoist are marked complete and unlinked here, not deleted. If both sides changed, the latest change wins; see the log.
          </p>

          <details className="todoist-details">
            <summary>Webhook (optional, for immediate updates from Todoist)</summary>
            <p className="muted small">
              Without a webhook, syncing checks for changes every 3 minutes. For immediate updates, create an app in Todoist App Console (Settings → Integrations → Developer → App Console), enter the URL below as the webhook URL, choose the <code>item:*</code> events, and save the client secret here.
            </p>
            <div className="grid2">
              <Field label="Webhook URL">
                <div className="actions">
                  <code className="todoist-url">{v.webhook_url}</code>
                  <Copy text={v.webhook_url} />
                </div>
              </Field>
              <Field label="Client Secret">
                <Input type="password" value={secret} onChange={setSecret} placeholder={v.webhook_secret_set ? '•••••••• (gespeichert)' : ''} autoComplete="off" />
              </Field>
            </div>
            <p className="actions">
              <button className="btn secondary" disabled={!secret.trim()} onClick={async () => (await save({ webhook_secret: secret })) && setSecret('')}>
                Save secret
              </button>
              {v.webhook_secret_set && (
                <button className="btn ghost" onClick={() => save({ webhook_secret: '' }, "Removed")}>
                  Remove webhook
                </button>
              )}
            </p>
          </details>

          <details className="todoist-details" open={v.log.some((e: any) => e.level === 'error' || e.level === 'conflict') || undefined}>
            <summary>Log ({v.log.length})</summary>
            {v.log.length ? (
              <ul className="todoist-log">
                {v.log.map((e: any) => (
                  <li key={e.id}>
                    <Badge tone={LEVEL_TONE[e.level] ?? 'gray'}>{LEVEL_LABEL[e.level] ?? e.level}</Badge> <span className="muted small">{dt(e.at)}</span> {e.message}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">No entries yet.</p>
            )}
          </details>
        </>
      )}
    </div>
  );
}
