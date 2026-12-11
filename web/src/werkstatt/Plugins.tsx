import { useEffect, useState } from 'react';
import { api, ago, dt } from '../api';
import { Icon } from '../icons';
import { Badge, Check, Empty, Field, Link, Modal, PageHead, Spinner, Stat, Textarea, act, confirmAsk, navigate, toast, useLoad } from '../ui';
import type { WerkstattMe } from './Build';
import { PluginFrame } from './PluginFrame';
import { PublishModal, RatingCard } from './Marktplatz';
import { CoreProposalModal } from './Admin';
import { NAMES, PluginIcon, ScopeBadge, refreshPlugins, usd } from './shared';
import { ConsentModal, ScopeList, scopeInfos, type ScopeInfo } from './scopes';
import { DiffList, ProMark, SignatureNotice, VersionBadges, type DiffData, type SignatureData, type VersionBadgesData } from './badges';
import { SortableGrid } from '../sortable/Sortable';

/** „Meine Plugins“ (list, examples, import) and the page of one plugin (versions, rollout, health, change). */

export interface Health {
  installs: number;
  usage_7d: number;
  usage_30d: number;
  errors_24h: number;
  errors_7d: number;
  last_error: string;
  last_error_at: string | null;
  votes: number;
  rating: number | null;
  reviews: number;
  killed: boolean;
  avg_ms_24h?: number;
  error_rate_24h?: number;
}
export interface PluginBrief {
  id: string;
  slug: string;
  name: string;
  icon: string;
  description: string;
  category: string;
  scope: 'private' | 'location' | 'agency' | 'marketplace';
  status: string;
  origin: string;
  version: string;
  scopes: ScopeInfo[];
  risk: string;
  entries: Entries | null;
  mine: boolean;
  can_manage: boolean;
  active_here: boolean;
  enabled_here: boolean;
  killed_reason: string;
  wish_id: string | null;
  core_status: string;
  core_version: string;
  owner?: { user: string; location: string };
  health?: Health;
  updated_at: string;
}
interface Entries {
  page: { title: string; icon?: string } | null;
  panels: { id: string; on: string; title: string }[];
  widgets: { id: string; title: string }[];
  actions: { id: string; label: string }[];
  jobs: { id: string; label: string; every: string; at?: string }[];
}
interface VersionBrief {
  id: string;
  version: string;
  status: string;
  changelog: string;
  source: string;
  created_at: string;
  active: boolean;
  scopes: string[];
  ok: boolean;
  issues: string[];
  warnings: number;
  badges?: VersionBadgesData;
  diff?: DiffData | null;
}
interface PluginFull extends PluginBrief {
  manifest: { scopes: string[]; entries: Entries; server?: { mode: string } } | null;
  versions: VersionBrief[];
  installs?: { id: string; location: string; private: boolean; enabled: boolean }[];
  runs?: { kind: string; entry_id: string; status: string; detail: string; ms: number; created_at: string }[];
  created_count?: number;
  wish: { id: string; title: string } | null;
}
interface Example {
  key: string;
  name: string;
  icon: string;
  description: string;
  scopes: ScopeInfo[];
  entries: Entries;
  wish: string;
  installed: string | null;
}

export const STATUS_LABEL: Record<string, string> = { active: 'Active', killed: 'Automatically disabled', in_core: NAMES.inCore, off: 'Off' };
const SOURCE_LABEL: Record<string, string> = { ai: "AI", change: "Change", example: 'Example', import: 'Import', manual: "Manual" };

export function entrySummary(e: Entries | null): string[] {
  if (!e) return [];
  const out: string[] = [];
  if (e.page) out.push(`Page “${e.page.title}”`);
  for (const p of e.panels ?? []) out.push(`Panel „${p.title}“ (${p.on === 'contact' ? "Contact" : 'Deal'})`);
  for (const w of e.widgets ?? []) out.push(`Widget “${w.title}”`);
  for (const a of e.actions ?? []) out.push(`Automation step “${a.label}”`);
  for (const j of e.jobs ?? []) out.push(`Job “${j.label}”`);
  return out;
}

export function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function PluginCard({ p }: { p: PluginBrief }) {
  const errors = p.health?.errors_7d ?? 0;
  return (
    <Link to={`werkstatt/plugins/${p.id}`} className="wk-row card wk-plugin" tour="wk-plugin-card">
      <span className="wk-ico">
        <PluginIcon name={p.icon} size={20} />
      </span>
      <div className="grow">
        <strong>{p.name}</strong> <span className="muted small">v{p.version}</span>
        <div className="muted small">{p.description}</div>
        <div className="wk-badges">
          <ScopeBadge scope={p.scope} />
          {p.status !== 'active' && <Badge tone={p.status === 'killed' ? 'red' : 'purple'}>{STATUS_LABEL[p.status] ?? p.status}</Badge>}
          {p.active_here && !p.enabled_here && <Badge tone="gray">Disabled</Badge>}
          {errors > 0 && <Badge tone="yellow">{errors} errors (7 days)</Badge>}
          {entrySummary(p.entries).slice(0, 2).map((s) => (
            <span key={s} className="muted small">
              {s}
            </span>
          ))}
        </div>
      </div>
    </Link>
  );
}

export function PluginsTab({ me }: { me?: WerkstattMe }) {
  const list = useLoad(() => api.get<{ plugins: PluginBrief[] }>('/api/plugins'), []);
  const examples = useLoad(() => api.get<Example[]>('/api/plugins/examples'), []);
  const [example, setExample] = useState<Example>();
  const [importing, setImporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const plugins = list.data?.plugins ?? [];
  const mine = plugins.filter((p) => p.can_manage);
  const others = plugins.filter((p) => !p.can_manage);
  const install = async (e: Example) => {
    setBusy(true);
    const r = await act(() => api.post(`/api/plugins/examples/${e.key}/install`, { consent: e.scopes.map((s) => s.key) }), `“${e.name}” is ready`);
    setBusy(false);
    if (r) {
      setExample(undefined);
      void refreshPlugins();
      void list.reload();
      void examples.reload();
    }
  };
  return (
    <>
      <div className="actions" style={{ justifyContent: 'flex-end', marginBottom: 10 }}>
        <button className="btn secondary" data-tour="wk-import" onClick={() => setImporting(true)}>
          <Icon name="upload" size={14} /> Import plugin
        </button>
      </div>
      {list.loading && !list.data ? (
        <Spinner />
      ) : (
        <>
          {mine.length ? (
            <div className="wk-list" data-tour="wk-plugins">
              {mine.map((p) => (
                <PluginCard key={p.id} p={p} />
              ))}
            </div>
          ) : (
            <Empty tour="wk-plugins-empty">You don’t have a plugin yet. Try an example below or request one.</Empty>
          )}
          {others.length > 0 && (
            <>
              <h3>Shared with this sub-account</h3>
              <div className="wk-list">
                {others.map((p) => (
                  <PluginCard key={p.id} p={p} />
                ))}
              </div>
            </>
          )}
        </>
      )}
      <h3>Try an example</h3>
      <p className="muted small">Ready-made plugins show what you can build. They are installed for you only and can be removed at any time.{me && !me.can_build ? ` (${me.reason})` : ''}</p>
      <div className="wk-examples" data-tour="wk-examples">
        {(examples.data ?? []).map((e) => (
          <div className="card wk-example" key={e.key}>
            <div className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>
              <span className="wk-ico">
                <PluginIcon name={e.icon} size={20} />
              </span>
              <div className="grow">
                <strong>{e.name}</strong>
                <div className="muted small">{e.description}</div>
                <div className="muted small">{entrySummary(e.entries).join(' · ')}</div>
              </div>
            </div>
            <div className="actions" style={{ marginTop: 10 }}>
              {e.installed ? (
                <Link to={`werkstatt/plugins/${e.installed}`} className="btn secondary small">
                  Installed – view
                </Link>
              ) : (
                <button className="btn small" disabled={!me?.can_build} onClick={() => setExample(e)}>
                  Set up
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      {example && <ConsentModal title={`Set up “${example.name}”`} intro={example.wish} scopes={example.scopes} confirm="Set up" busy={busy} onConfirm={() => install(example)} onClose={() => setExample(undefined)} />}
      {importing && <ImportModal onClose={() => setImporting(false)} onDone={(id) => (setImporting(false), void refreshPlugins(), navigate(`werkstatt/plugins/${id}`))} />}
    </>
  );
}

interface Preview {
  name: string;
  version: string;
  description: string;
  scopes: ScopeInfo[];
  intact: boolean;
  entries: Entries;
  signature: SignatureData;
  pro_required: boolean;
}
function ImportModal({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const [text, setText] = useState('');
  const [pv, setPv] = useState<Preview>();
  const [ok, setOk] = useState(false);
  const [unverified, setUnverified] = useState(false);
  const [busy, setBusy] = useState(false);
  const parse = () => {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  };
  const check = async () => {
    const bundle = parse();
    if (!bundle) return void act(async () => Promise.reject(new Error('This is not valid JSON.')));
    setBusy(true);
    const r = await act(() => api.post<Preview>('/api/plugins/import/preview', { bundle }));
    setBusy(false);
    setPv(r);
    setOk(false);
    setUnverified(false);
  };
  const run = async () => {
    if (!pv) return;
    setBusy(true);
    const r = await act(() => api.post<PluginBrief>('/api/plugins/import', { bundle: parse(), consent: pv.scopes.map((s) => s.key), accept_unverified: pv.signature.state === 'signed' ? undefined : unverified }), 'Plugin imported');
    setBusy(false);
    if (r) onDone(r.id);
  };
  return (
    <Modal
      title="Import plugin"
      wide
      onClose={onClose}
      footer={
        pv ? (
          <>
            <button className="btn secondary" onClick={() => setPv(undefined)}>
              Back
            </button>
            <button className="btn" disabled={!ok || busy || pv.signature.state === 'invalid' || pv.pro_required || (pv.signature.state !== 'signed' && !unverified)} onClick={run}>
              Import
            </button>
          </>
        ) : (
          <button className="btn" disabled={busy || text.trim().length < 20} onClick={check}>
            Check
          </button>
        )
      }
    >
      {!pv ? (
        <>
          <p className="muted small">A plugin package (.gohigh-plugin.json) from another installation. It is checked before setup just like a plugin you build yourself.</p>
          <input type="file" accept=".json,application/json" onChange={(e) => e.target.files?.[0]?.text().then(setText)} />
          <Field label="Or paste it here">
            <Textarea value={text} onChange={setText} rows={8} placeholder='{ "format": "gohigh-plugin", … }' />
          </Field>
        </>
      ) : (
        <>
          <p>
            <strong>{pv.name}</strong> <span className="muted small">v{pv.version}</span>
          </p>
          <p className="muted">{pv.description}</p>
          <p className="muted small">{entrySummary(pv.entries).join(' · ')}</p>
          <SignatureNotice sig={pv.signature} proRequired={pv.pro_required} />
          {pv.signature.state !== 'signed' && pv.signature.state !== 'invalid' && <Check checked={unverified} onChange={setUnverified} label="I understand that this package is unverified and am installing it at my own risk." />}
          {!pv.intact && <div className="card notice-card">The package checksum does not match. Its contents have changed since export. Check where it came from.</div>}
          <h4>Plugin permissions</h4>
          <ScopeList scopes={pv.scopes} />
          <Check checked={ok} onChange={setOk} label="I have read and agree to these permissions." />
        </>
      )}
    </Modal>
  );
}

// --- one plugin ---------------------------------------------------------------------------------------------------------

export function PluginDetail({ id }: { id: string }) {
  const r = useLoad(() => api.get<PluginFull>(`/api/plugins/${id}`), [id]);
  const me = useLoad(() => api.get<WerkstattMe>('/api/werkstatt/me'), []);
  const [modal, setModal] = useState<'change' | 'uninstall' | 'kill' | 'publish' | 'core' | 'rollback' | null>(null);
  const [roll, setRoll] = useState<VersionBrief>();
  // Deep link from the alarm (push button or email): ?action=rollback opens the confirmation – it never rolls back by itself.
  useEffect(() => {
    if (new URLSearchParams(location.search).get('action') === 'rollback') {
      setModal('rollback');
      history.replaceState(history.state, '', location.pathname);
    }
  }, [id]);
  const p = r.data;
  if (r.loading && !p) return <Spinner />;
  if (!p) return <Empty action={<Link to="werkstatt/plugins">Back to plugins</Link>}>{r.error || "Plugin not found."}</Empty>;
  const admin = !!me.data?.admin;
  const manage = p.can_manage;
  const done = async (fn: () => Promise<unknown>, ok: string) => {
    if (await act(fn, ok) !== undefined) {
      void refreshPlugins();
      void r.reload();
    }
  };
  const mf = p.manifest;
  const current = new Set(mf?.scopes ?? []);
  const activate = (v: VersionBrief, consent?: string[]) => done(() => api.post(`/api/plugins/${p.id}/versions/${v.id}/activate`, { consent: consent ?? v.scopes }), `Version ${v.version} is active`);
  const rollTo = (v: VersionBrief) => (v.scopes.some((s) => !current.has(s)) ? setRoll(v) : void activate(v));
  const exportIt = async () => {
    const text = await act(() => api.text('GET', `/api/plugins/${p.id}/export`));
    if (text) download(`${p.slug}-${p.version}.gohigh-plugin.json`, text);
  };
  const h = p.health;
  return (
    <div className="wk-detail">
      <p>
        <Link to="werkstatt/plugins">← All plugins</Link>
      </p>
      <PageHead title={p.name} sub={p.description}>
        {p.active_here && p.enabled_here && mf?.entries.page && (
          <Link to={`plugin/${p.id}`} className="btn">
            <Icon name="play" size={14} /> Open
          </Link>
        )}
        {manage && p.status === 'active' && (
          <button className="btn secondary" data-tour="wk-change" onClick={() => setModal('change')}>
            <Icon name="hammer" size={14} /> {NAMES.change}
          </button>
        )}
        {p.active_here && (
          <button className="btn secondary" onClick={() => done(() => api.post(`/api/plugins/${p.id}/toggle`, { enabled: !p.enabled_here }), p.enabled_here ? 'Ausgeschaltet' : 'Eingeschaltet')}>
            <Icon name="power" size={14} /> {p.enabled_here ? "Turn off" : 'Turn on'}
          </button>
        )}
      </PageHead>
      <div className="wk-badges" style={{ marginBottom: 12 }}>
        <ScopeBadge scope={p.scope} />
        <Badge tone={p.status === 'active' ? 'green' : p.status === 'killed' ? 'red' : 'purple'}>{STATUS_LABEL[p.status] ?? p.status}</Badge>
        <span className="muted small">Version {p.version} · {p.origin === 'ai' ? 'Built by AI' : p.origin === 'example' ? 'Example' : p.origin === 'import' ? 'Imported' : "Built manually"}</span>
        {p.core_status && <Badge tone="purple">Core feature: {p.core_status === 'shipped' ? NAMES.inCore : 'Proposed'}</Badge>}
        {p.owner && <span className="muted small">By {p.owner.user} ({p.owner.location})</span>}
      </div>
      {p.status === 'killed' && (
        <div className="card notice-card" data-tour="wk-killed">
          <strong>Automatically disabled.</strong> {p.killed_reason}
          {(admin || (manage && p.versions.filter((v) => v.status === 'checked').length > 1)) && (
            <p style={{ marginBottom: 0 }} className="actions">
              {manage && p.versions.filter((v) => v.status === 'checked').length > 1 && (
                <button className="btn small" onClick={() => setModal('rollback')}>
                  <Icon name="undo" size={14} /> Roll back to the previous version
                </button>
              )}
              {admin && (
                <button className="btn secondary small" onClick={() => done(() => api.post(`/api/plugins/${p.id}/revive`), 'Wieder eingeschaltet')}>
                  Wieder einschalten
                </button>
              )}
            </p>
          )}
        </div>
      )}
      {p.status === 'in_core' && <div className="card notice-card">This feature is now part of {NAMES.inCore} (starting in version {p.core_version}). This plugin has been superseded.</div>}

      <div className="grid2">
        <div className="card">
          <h3>Permissions</h3>
          <ScopeList scopes={p.scopes} />
          <h4>Where it appears</h4>
          <ul className="wk-entries">
            {entrySummary(p.manifest?.entries ?? p.entries).map((s) => (
              <li key={s}>{s}</li>
            ))}
            {mf?.server && <li>Server logic: {mf.server.mode === 'script' ? 'Sandbox script' : 'Declarative steps'}</li>}
          </ul>
        </div>
        <div className="card" data-tour="wk-rollout">
          <h3>Available to</h3>
          <p>
            <ScopeBadge scope={p.scope} />
          </p>
          <p className="muted small">Private → Sub-account → Agency-wide → {NAMES.marktplatz}. Each level makes the plugin available to more people. It always runs with each person’s own permissions.</p>
          <div className="actions">
            {manage && p.scope === 'private' && p.status === 'active' && (
              <button className="btn secondary small" onClick={() => confirmAsk(`Share “${p.name}” with everyone in this sub-account?`) && done(() => api.post(`/api/plugins/${p.id}/scope`, { scope: 'location' }), 'Shared with the sub-account')}>
                Share with sub-account
              </button>
            )}
            {admin && p.scope === 'location' && p.status === 'active' && (
              <button className="btn secondary small" onClick={() => confirmAsk(`Make “${p.name}” available in every agency sub-account?`) && done(() => api.post(`/api/plugins/${p.id}/scope`, { scope: 'agency' }), 'Shared across the agency')}>
                Share across agency
              </button>
            )}
            {manage && (p.scope === 'location' || (p.scope === 'agency' && admin)) && (
              <button className="btn ghost small" onClick={() => done(() => api.post(`/api/plugins/${p.id}/scope`, { scope: 'private' }), 'Made private')}>
                Make private
              </button>
            )}
            {admin && p.scope !== 'marketplace' && p.status === 'active' && (
              <button className="btn small" data-tour="wk-publish" onClick={() => setModal('publish')}>
                <Icon name="store" size={14} /> Publish to {NAMES.marktplatz}
                {me.data && !me.data.license.pro && <ProMark />}
              </button>
            )}
            {p.scope === 'marketplace' && (
              <Link to={`marktplatz/${p.id}`} className="btn secondary small">
                View in {NAMES.marktplatz}
              </Link>
            )}
            {admin && p.status !== 'in_core' && (
              <button className="btn secondary small" data-tour="wk-core" onClick={() => setModal('core')}>
                <Icon name="rocket" size={14} /> Propose as a core feature
              </button>
            )}
          </div>
        </div>
      </div>

      {p.active_here && p.enabled_here && mf?.entries.page && p.status === 'active' && (
        <div className="card">
          <h3>Preview</h3>
          <PluginFrame pluginId={p.id} entry="page" title={p.name} height={320} />
        </div>
      )}

      {p.active_here && p.status === 'active' && <RatingCard pluginId={p.id} />}

      {manage && h && (
        <div className="card" data-tour="wk-health">
          <h3>Health</h3>
          <SortableGrid id="werkstatt.health" className="stats">
            <Stat label="Installationen" value={h.installs} />
            <Stat label="Usage (30 days)" value={h.usage_30d} sub={`${h.usage_7d} in 7 days`} />
            <Stat label="Errors (7 days)" value={h.errors_7d} sub={`${h.errors_24h} in 24 hours`} />
            <Stat label="Votes" value={h.votes} sub={h.rating !== null ? `Rating ${h.rating}/5 (${h.reviews})` : 'No ratings yet'} />
            <Stat label="Response time (24 hours)" value={h.avg_ms_24h ? `${h.avg_ms_24h} ms` : '–'} sub={h.error_rate_24h ? `${Math.round(h.error_rate_24h * 100)}% errors` : 'No errors'} />
          </SortableGrid>
          {h.last_error && (
            <p className="muted small">
              Last error {ago(h.last_error_at)}: {h.last_error}
            </p>
          )}
          {p.runs && p.runs.length > 0 && (
            <details>
              <summary>Recent runs</summary>
              <div className="table-wrap">
                <table>
                  <tbody>
                    {p.runs.map((x, i) => (
                      <tr key={i}>
                        <td>{dt(x.created_at)}</td>
                        <td>{x.kind === 'job' ? 'Job' : "Action"} {x.entry_id}</td>
                        <td>
                          <Badge tone={x.status === 'ok' ? 'green' : 'red'}>{x.status === 'ok' ? 'ok' : "Error"}</Badge>
                        </td>
                        <td className="muted small">{x.detail}</td>
                        <td className="muted small">{x.ms} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
          <p style={{ marginBottom: 0 }} className="actions">
            {manage && p.versions.filter((v) => v.status === 'checked').length > 1 && (
              <button className="btn secondary small" data-tour="wk-rollback" onClick={() => setModal('rollback')}>
                <Icon name="undo" size={14} /> Roll back to the previous version
              </button>
            )}
            {admin && p.status === 'active' && (
              <button className="btn danger small" onClick={() => setModal('kill')}>
                Emergency stop: disable now
              </button>
            )}
          </p>
        </div>
      )}

      {manage && (
        <div className="card" data-tour="wk-versions">
          <h3>Versions</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Version</th>
                  <th>Changes and signature</th>
                  <th>From</th>
                  <th>Date</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {p.versions.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <strong>{v.version}</strong> {v.active && <Badge tone="green">active</Badge>}
                    </td>
                    <td>
                      {v.changelog || '–'}
                      <DiffList d={v.diff} />
                      {v.status !== 'checked' && v.issues.length > 0 && <div className="muted small">Validation failed: {v.issues[0]}</div>}
                      <VersionBadges b={v.badges} />
                    </td>
                    <td>{SOURCE_LABEL[v.source] ?? v.source}</td>
                    <td className="muted small">{dt(v.created_at)}</td>
                    <td>
                      {!v.active && v.status === 'checked' && p.status === 'active' && (
                        <button className="btn secondary small" onClick={() => rollTo(v)}>
                          Use this version
                        </button>
                      )}
                      {v.status !== 'checked' && <Badge tone="red">failed</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {manage && p.installs && p.installs.length > 0 && (
        <div className="card">
          <h3>Installationen</h3>
          <ul className="wk-entries">
            {p.installs.map((i) => (
              <li key={i.id}>
                {i.location} · {i.private ? 'Only the author' : "Entire sub-account"} {!i.enabled && <Badge tone="gray">Off</Badge>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="actions" style={{ marginTop: 16 }}>
        <button className="btn secondary small" onClick={exportIt}>
          <Icon name="download" size={14} /> Export (JSON)
        </button>
        {p.active_here && (
          <button className="btn secondary small" onClick={() => setModal('uninstall')}>
            Uninstall
          </button>
        )}
        {manage && (
            <button className="btn danger small" onClick={() => confirmAsk(`Permanently delete “${p.name}” and all its versions?`) && act(() => api.del(`/api/plugins/${p.id}`), "Deleted").then((x) => x && (void refreshPlugins(), navigate('werkstatt/plugins')))}>
            Delete
          </button>
        )}
        {p.wish && (
          <Link to={`wishes/${p.wish.id}`} className="btn ghost small">
            Request: {p.wish.title}
          </Link>
        )}
      </div>

      {modal === 'change' && <ChangeModal p={p} onClose={() => setModal(null)} />}
      {modal === 'uninstall' && <UninstallModal p={p} onClose={() => setModal(null)} onDone={() => (setModal(null), void refreshPlugins(), void r.reload())} />}
      {modal === 'rollback' && <RollbackModal p={p} onClose={() => setModal(null)} onDone={() => (setModal(null), void refreshPlugins(), void r.reload())} />}
      {modal === 'kill' && <KillModal p={p} onClose={() => setModal(null)} onDone={() => (setModal(null), void refreshPlugins(), void r.reload())} />}
      {modal === 'publish' && <PublishModal plugin={{ id: p.id, name: p.name, version: p.version }} onClose={() => setModal(null)} onDone={() => (setModal(null), void r.reload())} />}
      {modal === 'core' && <CoreProposalModal plugin={{ id: p.id, name: p.name }} onClose={() => setModal(null)} onDone={() => (setModal(null), navigate('werkstatt/core'))} />}
      {roll && (
        <ConsentModal
          title={`Switch to version ${roll.version}`}
          intro="This version requests additional permissions."
          scopes={scopeInfos(roll.scopes)}
          confirm="Activate version"
          onConfirm={() => (void activate(roll), setRoll(undefined))}
          onClose={() => setRoll(undefined)}
        />
      )}
    </div>
  );
}

function ChangeModal({ p, onClose }: { p: PluginFull; onClose: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const est = useLoad(() => api.get<{ typical_usd: number; max_usd: number }>('/api/werkstatt/estimate?kind=change'), []);
  const go = async () => {
    setBusy(true);
    const r = await act(() => api.post<{ id: string }>(`/api/werkstatt/plugins/${p.id}/change`, { feedback: text.trim() }));
    setBusy(false);
    if (r) (onClose(), navigate(`werkstatt/${r.id}`));
  };
  return (
    <Modal
      title={`${NAMES.change}: ${p.name}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={busy || text.trim().length < 5} onClick={go}>
            <Icon name="hammer" size={14} /> Build new version
          </button>
        </>
      }
    >
      <p className="muted small">Describe what should change. This creates a new version; the current one stays in the version list and can be reactivated at any time.</p>
      <Field label="What should change?">
        <Textarea value={text} onChange={setText} rows={5} placeholder="For example: Show birthdays for the next 30 days instead of 14." />
      </Field>
      {est.data && (
        <p className="muted small">
          Estimated AI cost: about {usd(est.data.typical_usd)}, up to {usd(est.data.max_usd)}. If the new version requests additional permissions, you’ll be asked before activating it.
        </p>
      )}
    </Modal>
  );
}

function UninstallModal({ p, onClose, onDone }: { p: PluginFull; onClose: () => void; onDone: () => void }) {
  const [cleanup, setCleanup] = useState(false);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const r = await act(() => api.post<{ removed: number; failed: number }>(`/api/plugins/${p.id}/uninstall`, { cleanup }));
    setBusy(false);
    if (r) {
      toast(cleanup ? `Uninstalled; removed ${r.removed} records${r.failed ? `, ${r.failed} could not be removed` : ''}` : 'Uninstalled');
      onDone();
    }
  };
  return (
    <Modal
      title={`Uninstall “${p.name}”`}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn danger" disabled={busy} onClick={go}>
            Uninstall
          </button>
        </>
      }
    >
      <p>This removes the plugin from this sub-account. Its code remains in {NAMES.werkstatt} if you need it again.</p>
      <Check checked={cleanup} onChange={setCleanup} label={`Also remove records created by the plugin (${p.created_count ?? 0}) and its stored data`} />
    </Modal>
  );
}

function KillModal({ p, onClose, onDone }: { p: PluginFull; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  return (
    <Modal
      title="Disable plugin"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn danger" onClick={async () => (await act(() => api.post(`/api/plugins/${p.id}/kill`, { reason }), 'Disabled')) && onDone()}>
            Disable now
          </button>
        </>
      }
    >
      <p>“{p.name}” will be stopped in every sub-account (pages, panels, widgets, jobs, and automation steps). You can turn it back on later.</p>
      <Field label="Reason (visible to affected users)">
        <Textarea value={reason} onChange={setReason} rows={2} />
      </Field>
    </Modal>
  );
}


/** One-click rollback: the version before runs again (installs, the Marktplatz listing and a killed plugin included). */
function RollbackModal({ p, onClose, onDone }: { p: PluginFull; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const checked = p.versions.filter((v) => v.status === 'checked');
  const cur = checked.findIndex((v) => v.active);
  const target = checked[cur + 1] ?? checked.find((v) => !v.active);
  const go = async () => {
    setBusy(true);
    const r = await act(() => api.post<{ from: string; to: string; unpublished: boolean; revived: boolean }>(`/api/plugins/${p.id}/rollback`, {}));
    setBusy(false);
    if (r) {
      toast(`Rolled back: version ${r.to} is active again${r.revived ? ' (plugin re-enabled)' : ''}${r.unpublished ? `; removed from ${NAMES.marktplatz} (the older version was never reviewed there)` : ''}`);
      onDone();
    }
  };
  return (
    <Modal
      title={`Roll back “${p.name}”`}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" data-tour="wk-rollback-ok" disabled={busy || !target} onClick={go}>
            <Icon name="undo" size={14} /> Roll back
          </button>
        </>
      }
    >
      {target ? (
        <>
          <p>
            Version <strong>{p.version}</strong> will be replaced by the previous version <strong>{target.version}</strong> for you, everyone who installed the plugin, and in {NAMES.marktplatz}. A disabled plugin will be re-enabled.
          </p>
          <VersionBadges b={target.badges} />
          <p className="muted small">The current version stays in the version list and can be reactivated at any time. You won’t be asked again for permissions you already approved.</p>
        </>
      ) : (
        <p>There is no older checked version to roll back to.</p>
      )}
    </Modal>
  );
}
