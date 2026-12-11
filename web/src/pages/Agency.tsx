import { useState } from 'react';
import { ago, api, d, dt, euro } from '../api';
import { useSession, type Branding } from '../session';
import { useAppInfo } from '../demo';
import { LearnLink } from '../tour/learn';
import { AcademyWelcome } from '../tour/welcome';
// The default tab is in this chunk; every other tab loads when opened (web/src/lazy.tsx).
import { PageSuspense, lazyPages } from '../lazy';
const { AllTasks, ApiAndMcp, AuditLog, MailAccounts } = lazyPages(() => import('./AgencyPlatform'), 'AllTasks', 'ApiAndMcp', 'AuditLog', 'MailAccounts');
import { ProjectsOverview } from './Project';
const { AllContacts, AllDeals } = lazyPages(() => import('./AgencyLists'), 'AllContacts', 'AllDeals');
const { AgencyDocs } = lazyPages(() => import('./Docs'), 'AgencyDocs');
const { SupabaseMirror } = lazyPages(() => import('./SupabaseMirror'), 'SupabaseMirror');
const { SaasAdmin } = lazyPages(() => import('./Saas'), 'SaasAdmin');
const { CloudConsole } = lazyPages(() => import('./CloudConsole'), 'CloudConsole');
const { OAuthApps } = lazyPages(() => import('./OAuthConnect'), 'OAuthApps');
const { MailboxAgencyCard } = lazyPages(() => import('./Mailboxes'), 'MailboxAgencyCard');
const { LoginSettings } = lazyPages(() => import('./LoginSettings'), 'LoginSettings');
const { TodoistSync } = lazyPages(() => import('./TodoistSync'), 'TodoistSync');
const { OpenShortsSetup } = lazyPages(() => import('./VideoStudio'), 'OpenShortsSetup');
const { AgencyIntegrationsHub } = lazyPages(() => import('./Integrations'), 'AgencyIntegrationsHub');
const { AiTools } = lazyPages(() => import('./AiTools'), 'AiTools');
const { AiConnections } = lazyPages(() => import('./AiConnections'), 'AiConnections');
const { ComposioAgencySetup } = lazyPages(() => import('./Composio'), 'ComposioAgencySetup');
const { NangoAgencySetup } = lazyPages(() => import('./Nango'), 'NangoAgencySetup');
const { CogneeAgencySetup } = lazyPages(() => import('./CogneeAgency'), 'CogneeAgencySetup');
const { McpServers } = lazyPages(() => import('./McpServers'), 'McpServers');
const { PartnerLinks } = lazyPages(() => import('./PartnerLinks'), 'PartnerLinks');
const { BrandingLook, LogoPreview, LogoSet } = lazyPages(() => import('../theme/BrandingLook'), 'BrandingLook', 'LogoPreview', 'LogoSet');
import { SignupLink } from '../referrals';
import { Badge, Check, CodeBox, Empty, Field, Input, Modal, PageHead, Select, Spinner, Textarea, act, confirmAsk, navigate, toast, useLoad } from '../ui';
import { SnapshotTemplates } from './SnapshotTemplates';
import { Slot } from '../slots';
import { AgencyTabs } from '../areas/SettingsTabs';
import { MoreFields } from '../areas/fields';
import { DEFAULT_CLIENT_PERMS, PermissionPicker } from './PermissionPicker';
import { TIME_ZONE_OPTIONS } from '../time-zones';
import { COUNTRY_REGION_OPTIONS } from '../../../shared/region-options';
import { formatPhoneForRegion } from '../regional-format';
const { AgencyFeedback } = lazyPages(() => import('./FeedbackAdmin'), 'AgencyFeedback');
const { SystemHealth } = lazyPages(() => import('./SystemHealth'), 'SystemHealth');
const { UmzugAssistent } = lazyPages(() => import('./UmzugAssistent'), 'UmzugAssistent');


export function DomainBadge({ status }: { status?: { status: string; message?: string } }) {
  if (!status) return null;
  const map: Record<string, [string, any]> = {
    active: ['HTTPS active', 'green'],
    pending_dns: ['Waiting for DNS', 'yellow'],
    pending: ['Setting up', 'blue'],
    unverified: ['Unverified', 'yellow'],
    error: ["Error", 'red'],
  };
  const [label, tone] = map[status.status] ?? [status.status, 'gray'];
  return (
    <span title={status.message}>
      <Badge tone={tone}>{label}</Badge>
    </span>
  );
}

function randomPassword() {
  const a = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint32Array(14)), (n) => a[n % a.length]).join('');
}


function NewClient({ snapshots, onClose, onDone }: { snapshots: any[]; onClose: () => void; onDone: (r: any) => void }) {
  const [f, setF] = useState<any>({ name: '', timezone: 'Europe/Berlin', country_code: 'DE', email: '', phone: '', website: '', snapshot_id: '', activate_workflows: false });
  const [login, setLogin] = useState(false);
  const [u, setU] = useState<any>({ email: '', name: '', password: randomPassword(), permissions: DEFAULT_CLIENT_PERMS });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const r = await act(() => api.post('/api/agency/clients', { ...f, user: login ? u : undefined }));
    setBusy(false);
    if (r) onDone({ ...r, password: login ? u.password : undefined });
  };
  return (
    <Modal
      title="New customer"
      onClose={onClose}
      wide
      footer={
        <button className="btn" disabled={!f.name || busy} onClick={save}>
          Create customer
        </button>
      }
    >
      <div className="grid2">
        <Field label="Company name *">
          <Input value={f.name} onChange={(v) => setF({ ...f, name: v })} autoFocus />
        </Field>
        <Field label="Company email (receives notifications)">
          <Input value={f.email} onChange={(v) => setF({ ...f, email: v })} />
        </Field>
        <Field label="Country/region">
          <Select value={f.country_code} onChange={(v) => setF({ ...f, country_code: v })} options={COUNTRY_REGION_OPTIONS} />
        </Field>
        <Field label="Phone">
          <Input type="tel" value={f.phone} onChange={(v) => setF({ ...f, phone: v })} onBlur={() => setF((x: any) => ({ ...x, phone: formatPhoneForRegion(x.phone, x.country_code) }))} />
        </Field>
      </div>
      <MoreFields id="agency-new-client" values={[f.website, f.timezone !== 'Europe/Berlin' && f.timezone]}>
        <div className="grid2">
          <Field label="Time zone">
            <Select value={f.timezone} onChange={(v) => setF({ ...f, timezone: v })} options={TIME_ZONE_OPTIONS} />
          </Field>
          <Field label="Website">
            <Input value={f.website} onChange={(v) => setF({ ...f, website: v })} />
          </Field>
        </div>
      </MoreFields>
        <Field label="Starter package (snapshot)" hint="Copies websites (including blog posts), funnels, forms, calendars, workflows, pipelines, templates, courses, and community groups — no contacts, students, or posts.">
        <Select value={f.snapshot_id} onChange={(v) => setF({ ...f, snapshot_id: v })} placeholder="– start empty –" options={snapshots.map((s) => [s.id, `${s.name} (${s.summary.funnels} pages, ${s.summary.workflows} workflows)`])} />
      </Field>
      {f.snapshot_id && <Check checked={f.activate_workflows} onChange={(v) => setF({ ...f, activate_workflows: v })} label="Activate workflows now (otherwise save as drafts)" />}
      <hr />
      <Check checked={login} onChange={setLogin} label="Create a customer login" />
      {login && (
        <>
          <div className="grid3">
            <Field label="Email">
              <Input value={u.email} onChange={(v) => setU({ ...u, email: v })} />
            </Field>
            <Field label="Name">
              <Input value={u.name} onChange={(v) => setU({ ...u, name: v })} />
            </Field>
            <Field label="Password">
              <Input value={u.password} onChange={(v) => setU({ ...u, password: v })} />
            </Field>
          </div>
          <MoreFields id="agency-new-client-perms" label="Limit areas">
            <Field label="Can access">
              <PermissionPicker value={u.permissions} onChange={(v) => setU({ ...u, permissions: v })} />
            </Field>
          </MoreFields>
        </>
      )}
    </Modal>
  );
}

function Clients() {
  const session = useSession();
  const overview = useLoad(() => api.get<any[]>('/api/agency/overview'), []);
  const snapshots = useLoad(() => api.get<any[]>('/api/snapshots'), []);
  const [modal, setModal] = useState(false);
  const [done, setDone] = useState<any>(null);
  const [brand, setBrand] = useState<any>(null);
  const open = (id: string) => session.switchLocation(id);
  if (!overview.data) return <Spinner />;
  const list = overview.data;
  return (
    <>
      <div className="row" style={{ marginBottom: 12, justifyContent: 'space-between' }}>
          <span className="muted">
          {list.length} customers · {list.reduce((n, l) => n + l.contacts, 0)} contacts · {list.reduce((n, l) => n + l.funnels.length, 0)} websites/funnels
        </span>
        <button className="btn" data-tour="clients-new" onClick={() => setModal(true)}>
          + New customer
        </button>
      </div>
      <div className="table-wrap" data-tour="clients-list">
        <table className="t">
          <thead>
            <tr>
              <th>Customer</th>
              <th>Contacts</th>
              <th>Leads (30 days)</th>
              <th>Pipeline</th>
              <th>Appointments</th>
              <th>Websites &amp; funnels</th>
              <th>Logins</th>
              <th>Active</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {list.map((l) => (
              <tr key={l.id}>
                <td>
                  <strong>{l.name}</strong>
                  {l.unread > 0 && (
                    <>
                      {' '}
                      <Badge tone="blue">{l.unread} unread</Badge>
                    </>
                  )}
                  <div className="muted small">since {d(l.created_at)}</div>
                </td>
                <td>{l.contacts}</td>
                <td>
                  {l.new_contacts} <span className="muted small">· {l.submissions} Forms</span>
                </td>
                <td>{euro(l.open_value)}</td>
                <td>{l.appointments}</td>
                <td className="small">
                  {l.funnels.map((f: any) => (
                    <div key={f.id}>
                      <a href={f.url} target="_blank" rel="noreferrer">
                        {f.domain || f.name}
                      </a>{' '}
                      {f.domain && <DomainBadge status={f.domain_status} />}
                    </div>
                  ))}
                  {!l.funnels.length && <span className="muted">–</span>}
                </td>
                <td>{l.users}</td>
                <td className="muted small">{l.last_activity ? ago(l.last_activity) : '–'}</td>
                <td className="actions">
                  <button className="btn small" onClick={() => open(l.id)}>
                    Open
                  </button>
                  <button
                    className="btn small secondary"
                    onClick={async () => {
                      const r = await act(() => api.post('/api/snapshots', { location_id: l.id, name: `${l.name} – template` }), 'Snapshot created');
                      if (r) snapshots.reload();
                    }}
                  >
                    As template
                  </button>
                  <button className="btn small secondary" onClick={() => setBrand(l)}>
                    Branding
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {brand && (
        <Modal title={`Branding: ${brand.name}`} onClose={() => setBrand(null)} wide>
          <BrandingSettings locationId={brand.id} onSaved={() => setBrand(null)} />
        </Modal>
      )}
      {modal && (
        <NewClient
          snapshots={snapshots.data ?? []}
          onClose={() => setModal(false)}
          onDone={(r) => {
            setModal(false);
            setDone(r);
            overview.reload();
            session.reload();
          }}
        />
      )}
      {done && (
        <Modal title={`${done.location.name} created`} onClose={() => setDone(null)} footer={<button className="btn" onClick={() => (setDone(null), open(done.location.id))}>Switch to customer</button>}>
          {done.created && (
            <p>
              From the snapshot: {done.created.funnels.length} websites/funnels, {done.created.forms.length} forms, {done.created.calendars.length} calendars, {done.created.workflows.length} workflows.
            </p>
          )}
          {done.user && (
            <>
              <p>Customer login (save this now; the password will not be shown again):</p>
              <CodeBox text={`${location.origin}/app  ·  ${done.user.email}  ·  ${done.password}`} />
            </>
          )}
          <p className="muted">Next step: enter the domain under Funnels & Websites in the customer account.</p>
        </Modal>
      )}
    </>
  );
}

/** An account snapshot can include agents, notes, wiki, help centre and learnings (server/modules/knowledge-snapshot.ts). */
const hasKnowledge = (s: any) => !!(s?.summary?.agents || s?.summary?.memories || s?.summary?.wiki_pages || s?.summary?.kb_articles || s?.summary?.learnings);

function Snapshots() {
  const session = useSession();
  const list = useLoad(() => api.get<any[]>('/api/snapshots'), []);
  const [src, setSrc] = useState(session.locationId);
  const [nameV, setName] = useState('');
  const [apply, setApply] = useState<any>(null);
  const [target, setTarget] = useState('');
  const [activate, setActivate] = useState(false);
  const [knowledge, setKnowledge] = useState(false);
  const [lang, setLang] = useState('');
  const importFile = async (file: File) => {
    const text = await file.text();
    let name = file.name.replace(/\.json$/, '');
    try {
      name = JSON.parse(text).name || name;
    } catch {
      /* the server reports bad files */
    }
    const r = await act(() => api.post('/api/snapshots/import', { name, data: text }), 'Snapshot imported');
    if (r) list.reload();
  };
  return (
    <>
      <SnapshotTemplates />
      <p className="muted">A snapshot is a starter package: websites with blog posts, funnels, forms, calendars, workflows, pipelines, templates, products, custom fields, courses (modules and lessons), and community group structure from a sub-account — without contacts, students, or community posts. Create new customer accounts in seconds.</p>
      <p className="muted">
        <b>Include account knowledge</b> also copies what the account has learned: AI agents and their instructions, their memory and saved notes, the wiki, help articles, and an insights page based on your metrics (best subject lines, lead sources, and channels). This is useful for a new region or brand; you can translate everything when applying the snapshot. Snapshots can contain internal knowledge, so do not share them with customers.
      </p>
      <div className="card row" style={{ alignItems: 'flex-end' }} data-tour="snapshots-create">
        <Field label="From sub-account">
          <Select value={src} onChange={setSrc} options={session.locations.map((l) => [l.id, l.name])} />
        </Field>
        <div className="grow">
          <Field label="Name">
          <Input value={nameV} onChange={setName} placeholder="e.g. Contractor website" />
          </Field>
        </div>
        <button className="btn" style={{ marginBottom: 12 }} onClick={() => act(() => api.post('/api/snapshots', { location_id: src, name: nameV, include_knowledge: knowledge }), 'Snapshot created').then(() => (setName(''), list.reload()))}>
          Create snapshot
        </button>
        <div style={{ marginBottom: 12 }}>
          <Check checked={knowledge} onChange={setKnowledge} label="Include account knowledge" />
        </div>
        <label className="btn secondary" style={{ marginBottom: 12 }}>
          Import JSON
          <input type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
        </label>
      </div>
      {list.data?.length ? (
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table className="t">
            <thead>
              <tr>
                <th>Name</th>
                <th>Contents</th>
                <th>Created</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((s) => (
                <tr key={s.id}>
                  <td>
                    <strong>{s.name}</strong>
                    {s.description && <div className="muted small">{s.description}</div>}
                  </td>
                  <td className="small">
                    {s.summary.funnels} websites/funnels ({s.summary.pages} pages) · {s.summary.forms} forms · {s.summary.calendars} calendars · {s.summary.workflows} workflows · {s.summary.pipelines} pipelines · {s.summary.templates} templates
                    {s.summary.blog_posts ? ` · ${s.summary.blog_posts} blog posts` : ''}
                    {s.summary.courses ? ` · ${s.summary.courses} courses (${s.summary.lessons} lessons)` : ''}
                    {s.summary.community_groups ? ` · ${s.summary.community_groups} community groups` : ''}
                    {hasKnowledge(s) && (
                      <div className="muted">
                        Knowledge: {s.summary.agents} AI agents · {s.summary.memories} notes · {s.summary.wiki_pages} wiki pages · {s.summary.kb_articles} help articles{s.summary.learnings ? ' · insights page' : ''}
                      </div>
                    )}
                  </td>
                  <td className="muted">{dt(s.created_at)}</td>
                  <td className="actions">
                    <button className="btn small" onClick={() => (setApply(s), setTarget(''), setLang(''))}>
                      Apply
                    </button>
                    <a className="btn small secondary" href={`/api/snapshots/${s.id}/download`}>
                      Download
                    </a>
                    <button className="btn small ghost" onClick={() => confirmAsk('Delete snapshot?') && act(() => api.del(`/api/snapshots/${s.id}`)).then(list.reload)}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No snapshots yet. Set up a sample customer with a website and workflows, then save it as a template.</Empty>
      )}
      {apply && (
        <Modal
          title={`Apply “${apply.name}”`}
          onClose={() => setApply(null)}
          footer={
            <button
              className="btn"
              disabled={!target}
              onClick={async () => {
                const r = await act(() => api.post(`/api/snapshots/${apply.id}/apply`, { location_id: target, activate_workflows: activate, translate_to: lang }));
                if (r) {
                  const k = hasKnowledge(apply) ? `, ${r.knowledge_agents ?? 0} AI agents, ${r.knowledge_wiki ?? 0} wiki pages${r.translated ? `, ${r.translated} texts translated` : ''}` : '';
                  toast(`Copied: ${r.funnels.length} websites/funnels, ${r.forms.length} forms, ${r.workflows.length} workflows${k}`);
                  setApply(null);
                }
              }}
            >
              Add
            </button>
          }
        >
          <p className="muted">Adds everything to the sub-account as a copy. Existing data remains unchanged.</p>
          <Field label="Target sub-account">
            <Select value={target} onChange={setTarget} placeholder="choose…" options={session.locations.map((l) => [l.id, l.name])} />
          </Field>
          <Check checked={activate} onChange={setActivate} label="Activate workflows now" />
          {hasKnowledge(apply) && (
            <Field label="Translate knowledge into" hint="Translates agent instructions, notes, wiki, help articles, and insights with the target sub-account’s AI assistant (uses AI credits). Leave blank to keep the original text.">
              <Select value={lang} onChange={setLang} options={[['', '– do not translate –'], ["English", "English"], ["French", "French"], ["Spanish", "Spanish"], ["Italian", "Italian"], ["Dutch", "Dutch"], ["Polish", "Polish"], ["German", "German"]]} />
            </Field>
          )}
        </Modal>
      )}
    </>
  );
}

function Domains() {
  const data = useLoad(() => api.get('/api/agency/domains'), []);
  if (!data.data) return <Spinner />;
  const { server_ip, agent, domains } = data.data;
  return (
    <>
      <div className="card" data-tour="domains-howto">
        <h2>Set up a customer domain</h2>
        <ol>
          <li>In the customer account, enter the domain under Funnels & Websites → Settings & Domain (for example, <code>smith-painting.com</code>).</li>
          <li>
            At the domain provider, create an <strong>A record</strong> pointing to <code>{server_ip || "the server IP"}</code> for <code>@</code> and <code>www</code>.
          </li>
          <li>Done: within a few minutes, the domain agent configures nginx and the SSL certificate. The status appears below.</li>
        </ol>
        {!agent && <p style={{ color: 'var(--red)' }}>The domain agent is not configured on this server (PGHL_AGENT_TOKEN is missing). Add domains manually to the proxy instead.</p>}
      </div>
      <div className="table-wrap" style={{ marginTop: 12 }} data-tour="domains-list">
        <table className="t">
          <thead>
            <tr>
              <th>Domain</th>
              <th>Type</th>
              <th>Customer</th>
              <th>Status</th>
              <th>Checked</th>
            </tr>
          </thead>
          <tbody>
            {domains.map((x: any) => (
              <tr key={x.domain}>
                <td>
                  <a href={`https://${x.domain}`} target="_blank" rel="noreferrer">
                    {x.domain}
                  </a>
                  {x.alias && <div className="muted small">+ {x.alias}</div>}
                </td>
                <td>{x.kind === 'app' ? 'Agency app' : 'Website/funnel'}</td>
                <td>{x.location ?? '–'}</td>
                <td>
                  <DomainBadge status={x} />
                  <div className="muted small">{x.message}</div>
                </td>
                <td className="muted">{x.checked_at ? ago(x.checked_at) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!domains.length && <Empty>No custom domains yet.</Empty>}
      </div>
      <p>
        <button className="btn small secondary" onClick={() => data.reload()}>
          Refresh
        </button>
      </p>
    </>
  );
}

function BrandingSettings({ locationId, onSaved }: { locationId?: string; onSaved?: () => void }) {
  const session = useSession();
  const url = locationId ? `/api/agency/locations/${locationId}/branding` : '/api/agency/branding';
  const b = useLoad(() => api.get(url), [url]);
  const agency = useLoad(() => (locationId ? api.get('/api/agency/branding') : Promise.resolve(null)), [locationId]);
  const info = useLoad(() => api.get('/api/agency/domains'), []);
  if (!b.data || (locationId && !agency.data)) return <Spinner />;
  const v = b.data;
  const fb = agency.data ?? {};
  const shown = { ...v, name: v.name || fb.name || '', color: v.color || fb.color || '#2563eb', logo_url: v.logo_url || fb.logo_url || '' };
  const set = (p: any) => b.setData({ ...v, ...p });
  // The client's own values over the agency's: what the logins actually see.
  const merged = (locationId ? { ...fb, ...Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '' && x !== undefined && x !== null)) } : v) as Branding;
  return (
    <>
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <div className="card" style={{ flex: '2 1 420px' }} data-tour="branding-form">
        <div className="grid2">
          <Field label={locationId ? 'App name for this customer' : 'Agency/app name'}>
            <Input value={v.name} onChange={(x) => set({ name: x })} placeholder={fb.name} />
          </Field>
          <Field label="Brand colour">
            <input type="color" value={shown.color} onChange={(e) => set({ color: e.target.value })} />
            {locationId && v.color && (
              <button className="btn small secondary" onClick={() => set({ color: '' })}>
                Agency color
              </button>
            )}
          </Field>
        </div>
        <h3 style={{ margin: '4px 0 8px' }}>Logos and favicon</h3>
        <LogoSet v={v as Branding} fb={fb} set={set} client={!!locationId} />
        <MoreFields id="agency-branding-login" label="Sign-in page text" values={[v.login_title, v.login_text, v.support_email]}>
          <Field label="Sign-in heading">
            <Input value={v.login_title} onChange={(x) => set({ login_title: x })} placeholder={`Sign in to ${shown.name}`} />
          </Field>
          <Field label="Login: Text">
            <Textarea value={v.login_text} onChange={(x) => set({ login_text: x })} rows={2} placeholder="Welcome to your customer portal." />
          </Field>
          <Field label="Support email (shown on sign-in page)">
            <Input value={v.support_email} onChange={(x) => set({ support_email: x })} />
          </Field>
        </MoreFields>
        <Field
          tour="branding-domain"
          label={locationId ? 'Customer sign-in domain (optional)' : 'Custom app domain'}
          hint={
            locationId ? (
              <>
                For example, <code>crm.example.com</code> — point an A record to <code>{info.data?.server_ip || "the server IP"}</code>. The sign-in page will show the customer’s branding.
              </>
            ) : (
              <>
                For example, <code>app.example.com</code> — point an A record to <code>{info.data?.server_ip || "the server IP"}</code>. Customers can then sign in there, and links in emails (booking, invoices) will use this domain once HTTPS is active.
              </>
            )
          }
        >
          <Input value={v.app_domain} onChange={(x) => set({ app_domain: x })} />
        </Field>
        {v.app_domain && <DomainBadge status={v.app_domain_status} />}
        <p>
          <button
            className="btn"
            onClick={async () => {
              const r = await act(() => api.patch(url, v), 'Branding saved');
              if (r) {
                b.setData(r);
                if (onSaved) onSaved();
                else session.reload();
              }
            }}
          >
            Save
          </button>
        </p>
      </div>
      <div className="card" style={{ flex: '1 1 260px' }} data-tour="branding-preview">
        <h2>Preview</h2>
        <LogoPreview shown={{ ...merged, name: shown.name, color: shown.color }} />
        <p className="muted small">{locationId ? 'What this customer sees when signing in. Blank fields use your agency branding.' : '“HyperLevel” will no longer appear anywhere, including on customer sign-in pages.'}</p>
      </div>
    </div>
    <BrandingLook locationId={locationId} />
    </>
  );
}

function Integrations() {
  const s = useLoad(() => api.get<any>('/api/agency/social'), []);
  const locs = useLoad(() => api.get<any[]>('/api/agency/overview'), []);
  const [url, setUrl] = useState<string | null>(null);
  const [key, setKey] = useState('');
  if (!s.data || !locs.data) return <Spinner />;
  const v = s.data;
  return (
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <div className="card" style={{ flex: '1 1 340px' }} data-tour="integrations-postiz">
        <h2>Postiz (Social Planner) <SignupLink id="postiz" /></h2>
        <p className="muted small">Postiz publishes the posts. Your customers can plan them in Social Planner without seeing Postiz.</p>
        <Field label="Address">
          <Input value={url ?? v.url} onChange={setUrl} placeholder="https://postiz.your-domain.example" />
        </Field>
        <Field label="API key" hint="Postiz → Settings → Public API">
          <Input type="password" value={key} onChange={setKey} placeholder={v.key_set ? '•••••••• (saved)' : ''} autoComplete="off" />
        </Field>
        <p>
          <button
            className="btn"
            onClick={async () => {
              const r = await act(() => api.patch('/api/agency/social', { url: url ?? v.url, ...(key ? { api_key: key } : {}) }), "Connected");
              if (r) (setKey(''), setUrl(null), s.reload());
            }}
          >
            Save and test
          </button>{' '}
          {v.key_set && (v.connected ? <Badge tone="green">connected</Badge> : <Badge tone="red">{v.error || 'Unavailable'}</Badge>)}
        </p>
      </div>
      {v.connected && (
        <div className="card" style={{ flex: '2 1 480px' }}>
          <h2>Channels → projects</h2>
          <p className="muted small">A channel can serve multiple projects (for example, your agency X account and a product). If a customer connects a channel, it is assigned to that customer automatically.</p>
          {v.channels.length ? (
            <table className="t">
              <tbody>
                {v.channels.map((c: any) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.name}</strong> <span className="muted small">{c.identifier}{c.profile ? ` · ${c.profile}` : ''}</span>
                      {!c.supported && <div className="muted small">Schedule in Postiz only (video/newsletter)</div>}
                    </td>
                    <td style={{ width: 280 }}>
                      <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                        {(c.location_ids ?? []).map((id: string) => (
                          <span key={id} className="social-chip" style={{ padding: '2px 8px' }}>
                            {locs.data!.find((l: any) => l.id === id)?.name ?? id}
                            <button
                              className="btn small ghost"
                              style={{ padding: '0 4px' }}
                              aria-label="Remove assignment"
                              onClick={async () => (await act(() => api.put(`/api/agency/social/channels/${c.id}`, { location_ids: c.location_ids.filter((x: string) => x !== id) }), "Removed")) && s.reload()}
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                      </div>
                      <Select
                        value=""
                        placeholder="+ Assign project"
                        onChange={async (loc) => {
                          if (loc && (await act(() => api.put(`/api/agency/social/channels/${c.id}`, { location_ids: [...(c.location_ids ?? []), loc] }), 'Zugeordnet'))) s.reload();
                        }}
                        options={locs.data!.filter((l: any) => !(c.location_ids ?? []).includes(l.id)).map((l: any) => [l.id, l.name])}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>No channels are connected in Postiz yet.</Empty>
          )}
        </div>
      )}
    </div>
  );
}

export function Agency({ tab = 'projects' }: { tab?: string }) {
  const cloud = !!useAppInfo()?.cloud?.enabled;
  return (
    <>
      <PageHead title="Agency" sub="Manage all projects, customers, templates, domains, white labeling, APIs, and logs in one place">
        <LearnLink label="learn" />
      </PageHead>
      {tab === 'projects' && <AcademyWelcome />}
      <AgencyTabs
        tabs={[
          ['projects', "Projects"],
          ['contacts', "Contacts"],
          ['deals', 'Deals'],
          ['tasks', "Tasks"],
          ['docs', "Documents"],
          ['clients', "Customers"],
          ['saas', 'SaaS'],
          ...(cloud ? ([['cloud', 'Cloud']] as [string, string][]) : []),
          ['snapshots', 'Snapshots'],
          ['umzug', "Switch over"],
          ['domains', 'Domains'],
          ['branding', "White label"],
          ['login', 'Sign-in'],
          ['integrations', "Integrations"],
          ['partner-links', "Partner links"],
          ['api', 'API & MCP'],
          ['mcp-servers', 'MCP servers'],
          ['ai-tools', "AI tools"],
          ['ai-providers', "AI providers (BYOK)"],
          ['feedback', 'Feedback'],
          ['audit', "Log"],
          ['system', 'System'],
        ]}
        value={tab}
        onChange={(t) => navigate(`agency/${t}`)}
      />
      <PageSuspense key={tab}>
      {tab === 'projects' && <ProjectsOverview />}
      {tab === 'contacts' && <AllContacts />}
      {tab === 'deals' && <AllDeals />}
      {tab === 'tasks' && <AllTasks />}
      {tab === 'docs' && <AgencyDocs />}
      {tab === 'clients' && (
        <>
          <Clients />
          <Slot name="agency.clients" />
        </>
      )}
      {tab === 'saas' && <SaasAdmin />}
      {tab === 'cloud' && cloud && <CloudConsole />}
      {tab === 'snapshots' && <Snapshots />}
      {tab === 'umzug' && <UmzugAssistent embedded />}
      {tab === 'domains' && <Domains />}
      {tab === 'branding' && (
        <>
          <BrandingSettings />
          <Slot name="agency.branding" />
        </>
      )}
      {tab === 'login' && <LoginSettings />}
      {tab === 'integrations' && (
        <AgencyIntegrationsHub>
          <Integrations />
          <OAuthApps />
          <MailAccounts />
          <MailboxAgencyCard />
          <SupabaseMirror />
          <TodoistSync />
          <OpenShortsSetup />
          <ComposioAgencySetup />
          <NangoAgencySetup />
          <CogneeAgencySetup />
        </AgencyIntegrationsHub>
      )}
      {tab === 'partner-links' && <PartnerLinks />}
      {tab === 'api' && <ApiAndMcp />}
      {tab === 'mcp-servers' && <McpServers agency />}
      {tab === 'ai-tools' && <AiTools agency />}
      {tab === 'ai-providers' && <AiConnections agency />}
      {tab === 'feedback' && <AgencyFeedback />}
      {tab === 'audit' && <AuditLog />}
      {tab === 'system' && (
        <>
          <SystemHealth />
          <Slot name="agency.system" />
        </>
      )}
      </PageSuspense>
    </>
  );
}
