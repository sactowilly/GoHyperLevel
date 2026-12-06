import { useEffect, useMemo, useState } from 'react';
import { api, dt } from '../api';
import { Icon } from '../icons';
import { useSession } from '../session';
import { Badge, Check, CodeBox, Empty, Field, Input, MergeHint, Modal, PageHead, Select, Spinner, Tabs, TagInput, Textarea, act, confirmAsk, navigate, toast, toastError, useLoad } from '../ui';
import { IntegrationsCatalog } from './Integrations';
import { DirectConnectors } from './Connectors';
import { SignupLink } from '../referrals';
import { NangoApps, NangoSuggestions } from './Nango';
import { McpServers } from './McpServers';
import { PageSuspense, lazyPages } from '../lazy';

const { BooksSync } = lazyPages(() => import('./BooksSync'), 'BooksSync');

/**
 * Apps & integrations (sub-account): the integrations catalogue plus everything Composio – 250+
 * apps to connect, app events as workflow triggers, the allow-list for the AI and MCP – and the
 * direct connectors. Workflow step editors for app actions live here too.
 */

type Json = Record<string, any>;
interface Toolkit {
  slug: string;
  name: string;
  logo: string;
  description: string;
  categories: string[];
  tools_count: number;
  triggers_count: number;
  no_auth: boolean;
  managed_auth: boolean;
  connection: string | null;
}
interface Conn {
  id: string;
  toolkit: string;
  toolkit_name: string;
  logo: string;
  status: string;
  status_reason: string;
  scope: string;
  created_at: string;
}

const STATUS: Record<string, [string, 'green' | 'yellow' | 'red' | 'gray' | 'blue']> = {
  active: ['Connected', 'green'],
  pending: ['Connecting', 'blue'],
  expired: ['Expired — reconnect', 'yellow'],
  failed: ['Failed', 'red'],
  error: ["Error", 'red'],
  inactive: ['Inactive', 'gray'],
  revoked: ['Revoked', 'gray'],
};
const SOURCE: Record<string, string> = { agency: 'Agency key', location: 'This sub-account’s key', env: 'Server environment key' };
const CONTACT_TARGETS: [string, string][] = [
  ['email', 'Email'],
  ['phone', "Phone"],
  ['first_name', "First name"],
  ['last_name', "Last name"],
  ['name', 'Name (shared)'],
  ['company', "Company"],
  ['address', "Address"],
  ['city', 'City'],
  ['postal_code', "Postcode"],
  ['country', "Country"],
  ['website', 'Website'],
  ['tags', 'Tags'],
];

const clip = (s: unknown, n: number) => {
  const t = String(s ?? '');
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

function AppLogo({ src, name, size = 32 }: { src?: string; name: string; size?: number }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return (
      <span className="cx-logo cx-logo-fallback" style={{ width: size, height: size }} aria-hidden>
        {name.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return <img className="cx-logo" src={src} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
}

/** After Composio sends the browser back (?composio=ok|pending|error&app=…): toast once, clean the address. */
function useComposioReturn(onDone?: () => void) {
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const st = q.get('composio');
    if (!st) return;
    if (st === 'ok') toast(`${q.get('app') ?? 'App'} connected`);
    else if (st === 'pending') toast(`${q.get('app') ?? 'App'}: connection is still being checked — refresh in a moment`);
    else toastError(q.get('msg') || 'Connection failed');
    history.replaceState(null, '', location.pathname);
    onDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

async function connectApp(toolkit: string) {
  const r = await act(() => api.post<{ url: string }>('/api/composio/connections', { toolkit }));
  if (r?.url) location.href = r.url;
}

// --- dynamic form from an action's JSON schema --------------------------------------------------------

export function schemaType(s: Json | undefined): string {
  if (!s) return 'string';
  const t = Array.isArray(s.type) ? s.type.find((x: string) => x !== 'null') : s.type;
  if (t) return t;
  const alt = (s.anyOf ?? s.oneOf ?? []).find((x: Json) => x.type && x.type !== 'null');
  if (alt) return schemaType(alt);
  if (s.properties) return 'object';
  if (s.items) return 'array';
  return 'string';
}

/** Form for an action's inputs. Values stay text (merge fields allowed); the server converts them. */
export function SchemaForm({ schema, values, onChange, merge = true }: { schema: Json | undefined; values: Json; onChange: (v: Json) => void; merge?: boolean }) {
  const [more, setMore] = useState(false);
  const props = Object.entries<Json>(schema?.properties ?? {});
  const req = new Set<string>(schema?.required ?? []);
  const required = props.filter(([k]) => req.has(k));
  const optional = props.filter(([k]) => !req.has(k));
  if (!props.length) return <p className="muted small">This action does not require any inputs.</p>;
  const set = (k: string, v: string) => onChange({ ...values, [k]: v });
  const field = ([k, s]: [string, Json]) => {
    const t = schemaType(s);
    const label = `${s.title || k}${req.has(k) ? ' *' : ''}`;
    const v = values?.[k] === undefined || values?.[k] === null ? '' : typeof values[k] === 'object' ? JSON.stringify(values[k]) : String(values[k]);
    const desc = s.description ? clip(s.description, 180) : '';
    if (Array.isArray(s.enum) && s.enum.length) return <Field key={k} label={label} hint={desc || undefined}><Select value={v} onChange={(x) => set(k, x)} placeholder="–" options={s.enum.map(String)} /></Field>;
    if (t === 'boolean') return <Field key={k} label={label} hint={desc || undefined}><Select value={v} onChange={(x) => set(k, x)} placeholder="–" options={[['true', "Yes"], ['false', "No"]]} /></Field>;
    if (t === 'object' || t === 'array') {
      const hint = `${desc ? `${desc} – ` : ''}${t === 'array' ? 'one value per line or a JSON array' : 'as JSON'}`;
      return <Field key={k} label={label} hint={hint}><Textarea value={v} onChange={(x) => set(k, x)} rows={3} /></Field>;
    }
    const long = t === 'string' && /body|text|content|message|description|html|markdown|comment|note|summary/i.test(k);
    const ph = s.default !== undefined ? String(s.default) : Array.isArray(s.examples) && s.examples.length ? String(s.examples[0]) : t === 'integer' || t === 'number' ? "Number" : '';
    return <Field key={k} label={label} hint={desc || undefined}>{long ? <Textarea value={v} onChange={(x) => set(k, x)} rows={4} placeholder={ph} /> : <Input value={v} onChange={(x) => set(k, x)} placeholder={ph} />}</Field>;
  };
  return (
    <div className="cx-form" data-tour="composio-form">
      {required.map(field)}
      {optional.length > 0 && (
        <>
          <button type="button" className="btn small ghost" onClick={() => setMore(!more)}>
            {more ? '▾' : '▸'} More fields ({optional.length})
          </button>
          {(more || optional.some(([k]) => values?.[k] !== undefined && values[k] !== '')) && optional.map(field)}
        </>
      )}
      {merge && <MergeHint />}
    </div>
  );
}

// --- Apps hub -----------------------------------------------------------------------------------------

export function AppsHub({ tab = 'catalog' }: { tab?: string }) {
  const value = ['catalog', 'composio', 'events', 'ai', 'direct', 'books', 'nango', 'mcp'].includes(tab) ? tab : 'catalog';
  return (
    <>
      <PageHead title="Apps & Integrations" sub="Built-in integrations, 250+ apps through Composio, and direct connections — everything connected to this sub-account." />
      <Tabs
        tabs={[
          ['catalog', 'Katalog'],
          ['composio', 'Composio apps'],
          ['events', 'App events'],
          ['ai', 'KI & MCP'],
          ['direct', 'Direct connections'],
          ['books', "Accounting"],
          ['nango', 'Nango'],
          ['mcp', 'MCP-Server'],
        ]}
        value={value}
        onChange={(t) => navigate(t === 'catalog' ? 'apps' : `apps/${t}`)}
      />
      {value === 'catalog' && (
        <IntegrationsCatalog
          agency={false}
          after={(q) => (
            <>
              <ComposioSuggestions q={q} />
              <NangoSuggestions q={q} />
            </>
          )}
        />
      )}
      {value === 'composio' && <ComposioApps />}
      {value === 'events' && <ComposioEvents />}
      {value === 'ai' && <ComposioAi />}
      {value === 'direct' && <DirectConnectors />}
      {value === 'books' && (
        <PageSuspense>
          <BooksSync />
        </PageSuspense>
      )}
      {value === 'nango' && <NangoApps />}
      {value === 'mcp' && <McpServers />}
    </>
  );
}

/** Under the native catalogue: matching Composio apps (or the most used ones), with logo and “Connect”. */
function ComposioSuggestions({ q }: { q: string }) {
  const st = useLoad(() => api.get<Json>('/api/composio'), []);
  const [list, setList] = useState<Toolkit[] | null>(null);
  const [err, setErr] = useState('');
  const term = q.trim();
  useEffect(() => {
    if (!st.data?.configured) return;
    const timer = setTimeout(() => {
      api
        .get<{ items: Toolkit[] }>(`/api/composio/toolkits${term.length >= 2 ? `?search=${encodeURIComponent(term)}` : ''}`)
        .then((r) => (setList(r.items.slice(0, 12)), setErr('')))
        .catch((e) => setErr(e.message));
    }, 250);
    return () => clearTimeout(timer);
  }, [term, st.data?.configured]);
  if (!st.data) return null;
  return (
    <div className="cx-suggest" data-tour="apps-composio-suggest">
      <h3 className="integ-h">
        <Icon name="apps" size={14} /> {term.length >= 2 ? `“${term}” through Composio` : '250+ more apps through Composio'}
      </h3>
      {!st.data.configured ? (
        <p className="muted small">
          Connect Slack, Notion, HubSpot, Shopify, Google Sheets, Calendly, and more with managed sign-in: {st.data.is_admin ? 'add a Composio key under Agency → Integrations → Setup.' : 'the agency needs to set up Composio first.'}
        </p>
      ) : err ? (
        <p className="muted small">{err}</p>
      ) : !list ? (
        <Spinner />
      ) : list.length ? (
        <>
          <div className="cx-grid">
            {list.map((t) => (
              <ToolkitCard key={t.slug} t={t} />
            ))}
          </div>
          <p className="small">
            <a href="/app/apps/composio" onClick={(e) => (e.preventDefault(), navigate('apps/composio'))}>
              Browse all Composio apps →
            </a>
          </p>
        </>
      ) : (
        <p className="muted small">No Composio apps found.</p>
      )}
    </div>
  );
}

function ToolkitCard({ t }: { t: Toolkit }) {
  const st = t.connection ? STATUS[t.connection] : null;
  return (
    <div className="card cx-tk">
      <div className="cx-tk-head">
        <AppLogo src={t.logo} name={t.name} />
        <div className="cx-tk-title">
          <strong>{t.name}</strong>
          <span className="muted small">{t.categories.slice(0, 2).join(' · ') || 'App'}</span>
        </div>
      </div>
      <p className="cx-tk-desc small">{clip(t.description, 120)}</p>
      <div className="cx-tk-foot">
        <span className="muted small">
          {t.tools_count} actions{t.triggers_count ? ` · ${t.triggers_count} events` : ''}
        </span>
        {t.no_auth ? (
          <Badge tone="blue">No sign-in required</Badge>
        ) : st && t.connection === 'active' ? (
          <Badge tone={st[1]}>{st[0]}</Badge>
        ) : (
          <button className="btn small" onClick={() => void connectApp(t.slug)}>
            {t.connection ? "Reconnect" : "Connect"}
          </button>
        )}
      </div>
    </div>
  );
}

// --- Composio-Apps: key, connected apps, catalogue -------------------------------------------------------

function ComposioApps() {
  const st = useLoad(() => api.get<Json>('/api/composio'), []);
  useComposioReturn(() => void st.reload());
  if (st.error) return <Empty>{st.error}</Empty>;
  if (!st.data) return <Spinner />;
  return (
    <div className="cx">
      <ComposioKeyCard v={st.data} onChange={st.reload} />
      {st.data.configured && <Connections conns={st.data.connections} onChange={st.reload} />}
      {st.data.configured && <Catalogue />}
    </div>
  );
}

function ComposioKeyCard({ v, onChange }: { v: Json; onChange: () => void }) {
  const [key, setKey] = useState('');
  const [open, setOpen] = useState(false);
  const [test, setTest] = useState<Json | null>(null);
  return (
    <div className="card" data-tour="apps-composio-status">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>Composio</h2>
        {v.configured ? <Badge tone="green">eingerichtet</Badge> : <Badge>not set up</Badge>}
      </div>
      <p className="muted small">
        Composio connects 250+ apps with managed sign-in (OAuth, API keys). Composio identifies this sub-account as <code>{v.user_id}</code>; its connections are separate from other sub-accounts.
      </p>
      {v.configured ? (
        <p className="small">
          Using: <strong>{SOURCE[v.source] ?? v.source}</strong> {v.key_hint && <code>{v.key_hint}</code>}
        </p>
      ) : (
        <p className="small">{v.is_admin ? 'Add a key once for the agency (Agency → Integrations → Setup), or add one here for this sub-account only.' : 'The agency has not set up Composio yet. You can optionally add your own key here.'}</p>
      )}
      <div className="row" style={{ gap: 6 }}>
        {v.configured && (
          <button className="btn small secondary" onClick={async () => setTest((await act(() => api.post('/api/composio/test'))) ?? null)}>
            Test connection
          </button>
        )}
        <button className="btn small ghost" onClick={() => setOpen(!open)}>
          {v.override ? 'Change own key' : 'Use a key for this sub-account'}
        </button>
        {v.override && (
          <button className="btn small ghost" onClick={async () => confirmAsk('Remove this Composio key? Apps connected with it will stop working.') && (await act(() => api.put('/api/composio/settings', { api_key: null }), "Removed")) && onChange()}>
            Remove own key
          </button>
        )}
      </div>
      {test && (
        <p className="small">
          <Badge tone="green">OK</Badge> {test.auth_configs} auth configuration{test.auth_configs === 1 ? '' : 's'} in the Composio project
          {test.webhook ? (test.webhook.exists ? (test.webhook.ours ? ' · Webhook points to HyperLevel' : ' · Webhook points elsewhere (app events still arrive)') : ' · Webhook will be created when the first app event arrives') : ''}
        </p>
      )}
      {open && (
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div className="grow">
            <Field label="Composio API key" hint={<>Composio → Settings → API Keys. The key is encrypted and never shown again. <SignupLink id="composio" /></>}>
              <Input type="password" value={key} onChange={setKey} autoComplete="off" placeholder={v.override ? `Saved ${v.override_hint}` : 'ak_…'} />
            </Field>
          </div>
          <button
            className="btn"
            style={{ marginBottom: 12 }}
            disabled={!key}
            onClick={async () => {
              if (await act(() => api.put('/api/composio/settings', { api_key: key }), "Saved")) (setKey(''), setOpen(false), onChange());
            }}
          >
            Save
          </button>
        </div>
      )}
    </div>
  );
}

function Connections({ conns, onChange }: { conns: Conn[]; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="card" data-tour="apps-composio-connected">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>Connected apps</h2>
        <button
          className="btn small secondary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            if (await act(() => api.get('/api/composio/connections?refresh=1'), 'Status aktualisiert')) onChange();
            setBusy(false);
          }}
        >
          <Icon name="refresh" size={13} /> Refresh
        </button>
      </div>
      {conns.length ? (
        <div className="cx-conns">
          {conns.map((c) => {
            const s = STATUS[c.status] ?? [c.status, 'gray'];
            return (
              <div key={c.id} className="cx-conn">
                <AppLogo src={c.logo} name={c.toolkit_name} size={28} />
                <div className="cx-conn-main">
                  <strong>{c.toolkit_name}</strong>
                  <span className="muted small">
                    since {dt(c.created_at)}
                    {c.status_reason ? ` · ${clip(c.status_reason, 80)}` : ''}
                  </span>
                </div>
                <Badge tone={s[1]}>{s[0]}</Badge>
                {c.status !== 'active' && c.status !== 'pending' && (
                  <button className="btn small" onClick={() => void connectApp(c.toolkit)}>
                    Reconnect
                  </button>
                )}
                <button className="btn small ghost" onClick={async () => confirmAsk(`Disconnect ${c.toolkit_name}? The Composio connection will be removed, and workflows using this app will fail.`) && (await act(() => api.del(`/api/composio/connections/${c.id}`), "Disconnected")) && onChange()}>
                  Disconnect
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="muted">No apps connected yet. Search below and choose “Connect.”</p>
      )}
    </div>
  );
}

function Catalogue() {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [items, setItems] = useState<Toolkit[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const cats = useLoad(() => api.get<{ id: string; name: string }[]>('/api/composio/categories').catch(() => []), []);
  const load = async (more = false) => {
    try {
      const p = new URLSearchParams();
      if (q.trim()) p.set('search', q.trim());
      if (cat) p.set('category', cat);
      if (more && cursor) p.set('cursor', cursor);
      const r = await api.get<{ items: Toolkit[]; next_cursor: string | null }>(`/api/composio/toolkits?${p}`);
      setItems(more ? [...(items ?? []), ...r.items] : r.items);
      setCursor(r.next_cursor);
      setErr('');
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  useEffect(() => {
    const timer = setTimeout(() => void load(), 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, cat]);
  return (
    <div className="card" data-tour="apps-composio-catalog">
      <h2>App-Katalog</h2>
      <div className="integ-toolbar">
        <input type="search" placeholder="Search: Shopify, HubSpot, Typeform, Calendly…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search Composio apps" />
        {(cats.data ?? []).length > 0 && (
          <div className="chips">
            <button className={`chip${cat === '' ? ' on' : ''}`} onClick={() => setCat('')}>
              All
            </button>
            {(cats.data ?? []).slice(0, 14).map((c) => (
              <button key={c.id} className={`chip${cat === c.id ? ' on' : ''}`} onClick={() => setCat(cat === c.id ? '' : c.id)}>
                {c.name}
              </button>
            ))}
          </div>
        )}
      </div>
      {err ? (
        <Empty>{err}</Empty>
      ) : !items ? (
        <Spinner />
      ) : items.length ? (
        <>
          <div className="cx-grid">
            {items.map((t) => (
              <ToolkitCard key={t.slug} t={t} />
            ))}
          </div>
          {cursor && (
            <p style={{ textAlign: 'center' }}>
              <button className="btn secondary" onClick={() => void load(true)}>
                Load more
              </button>
            </p>
          )}
        </>
      ) : (
        <Empty>No apps match your search.</Empty>
      )}
    </div>
  );
}

// --- App events (triggers) --------------------------------------------------------------------------------

function ComposioEvents() {
  const st = useLoad(() => api.get<Json>('/api/composio'), []);
  const list = useLoad(() => api.get<{ webhook_url: string | null; items: Json[] }>('/api/composio/triggers'), []);
  const [adding, setAdding] = useState(false);
  const [log, setLog] = useState<Json | null>(null);
  const [mapping, setMapping] = useState<Json | null>(null);
  if (!st.data || !list.data) return <Spinner />;
  if (!st.data.configured) return <Empty>Set up Composio first (Composio apps tab).</Empty>;
  const active = (st.data.connections as Conn[]).filter((c) => c.status === 'active');
  return (
    <div className="cx">
      <div className="card" data-tour="apps-events">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>App events</h2>
          <button className="btn" disabled={!active.length} onClick={() => setAdding(true)} data-tour="apps-events-new">
            + App event
          </button>
        </div>
        <p className="muted small">
          A new Shopify order, Typeform response, Calendly booking, or GitHub issue can create a contact (by email/phone) and start workflows with the <strong>“App event (Composio)”</strong> trigger. All fields are available there as{' '}
          <code>{'{{event.<field>}}'}</code> is available.
        </p>
        {!active.length && <p className="small">Connect an app first (Composio apps tab).</p>}
        {list.data.items.length ? (
          <div className="cx-table">
            <table className="t">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Status</th>
                  <th>Received</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.name}</strong>
                      <div className="muted small">
                        {r.toolkit_name} · {r.trigger_slug}
                        {r.tags.length ? ` · Tags: ${r.tags.join(', ')}` : ''}
                      </div>
                      {r.last_error && <div className="small" style={{ color: 'var(--red)' }}>{r.last_error}</div>}
                    </td>
                    <td>{r.status === 'active' ? <Badge tone="green">active</Badge> : r.status === 'paused' ? <Badge>paused</Badge> : <Badge tone="red">Error</Badge>}</td>
                    <td className="small">
                      {r.events}× {r.last_event_at ? <span className="muted">· last received {dt(r.last_event_at)}</span> : null}
                    </td>
                    <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                      <button className="btn small ghost" onClick={() => setLog(r)}>
                        Log
                      </button>
                      <button className="btn small ghost" onClick={() => setMapping(r)}>
                        Fields
                      </button>
                      <button className="btn small ghost" onClick={async () => (await act(() => api.patch(`/api/composio/triggers/${r.id}`, { status: r.status === 'active' ? 'paused' : 'active' }), r.status === 'active' ? "Paused" : "Active")) && list.reload()}>
                        {r.status === 'active' ? "Pause" : 'Activate'}
                      </button>
                      <button className="btn small ghost" onClick={async () => confirmAsk(`Delete “${r.name}”? This also removes the trigger from Composio.`) && (await act(() => api.del(`/api/composio/triggers/${r.id}`), "Deleted")) && list.reload()}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">No app events subscribed yet.</p>
        )}
        {list.data.webhook_url && (
          <p className="muted small">
            Composio sends events to <code>{list.data.webhook_url}</code> (signed; duplicate deliveries are detected).
          </p>
        )}
      </div>
      {adding && <NewTrigger conns={active} onClose={() => setAdding(false)} onDone={() => (setAdding(false), list.reload())} />}
      {log && <TriggerLog row={log} onClose={() => setLog(null)} />}
      {mapping && <TriggerMapping row={mapping} onClose={() => setMapping(null)} onDone={() => (setMapping(null), list.reload())} />}
    </div>
  );
}

function NewTrigger({ conns, onClose, onDone }: { conns: Conn[]; onClose: () => void; onDone: () => void }) {
  const [toolkit, setToolkit] = useState(conns[0]?.toolkit ?? '');
  const types = useLoad(() => (toolkit ? api.get<Json[]>(`/api/composio/triggers/types?toolkit=${encodeURIComponent(toolkit)}`) : Promise.resolve([])), [toolkit]);
  const [slug, setSlug] = useState('');
  const [config, setConfig] = useState<Json>({});
  const [tags, setTags] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const type = (types.data ?? []).find((x) => x.slug === slug);
  return (
    <Modal
      title="Subscribe to an app event"
      onClose={onClose}
      footer={
        <button
          className="btn"
          disabled={!slug || busy}
          onClick={async () => {
            setBusy(true);
            const r = await act(() => api.post('/api/composio/triggers', { toolkit, trigger_slug: slug, config, tags }), 'Subscribed — select the “App event (Composio)” trigger in your workflow');
            setBusy(false);
            if (r) onDone();
          }}
        >
          Subscribe
        </button>
      }
    >
      <Field label="App">
        <Select value={toolkit} onChange={(v) => (setToolkit(v), setSlug(''), setConfig({}))} options={conns.map((c) => [c.toolkit, c.toolkit_name] as [string, string])} />
      </Field>
      {types.error ? (
        <p className="muted">{types.error}</p>
      ) : !types.data ? (
        <Spinner />
      ) : types.data.length ? (
        <Field label="Event">
          <Select value={slug} onChange={(v) => (setSlug(v), setConfig({}))} placeholder="choose…" options={types.data.map((x) => [x.slug, x.name] as [string, string])} />
        </Field>
      ) : (
        <p className="muted">This app has no events in Composio.</p>
      )}
      {type && (
        <>
          {type.description && <p className="muted small">{clip(type.description, 300)}</p>}
          <SchemaForm schema={type.config} values={config} onChange={setConfig} merge={false} />
          {type.instructions && <p className="muted small">{clip(type.instructions, 400)}</p>}
        </>
      )}
      <Field label="Tags for the contact (optional)">
        <TagInput value={tags} onChange={setTags} />
      </Field>
      <p className="muted small">Without field mapping, HyperLevel looks for the email, phone, and name in the event. You can adjust the mapping later under “Fields.”</p>
    </Modal>
  );
}

function TriggerLog({ row, onClose }: { row: Json; onClose: () => void }) {
  const ev = useLoad(() => api.get<Json[]>(`/api/composio/triggers/${row.id}/events`), [row.id]);
  const [open, setOpen] = useState<string | null>(null);
  const LABEL: Record<string, [string, 'green' | 'yellow' | 'gray' | 'red']> = { ok: ['Contact + workflows', 'green'], no_contact: ["No contact", 'yellow'], ignored: ['Ignored', 'gray'] };
  return (
    <Modal title={`Protokoll: ${row.name}`} onClose={onClose} wide>
      {!ev.data ? (
        <Spinner />
      ) : ev.data.length ? (
        <table className="t">
          <tbody>
            {ev.data.map((e) => (
              <tr key={e.id}>
                <td className="small" style={{ whiteSpace: 'nowrap' }}>{dt(e.created_at)}</td>
                <td>
                  <Badge tone={(LABEL[e.status] ?? [e.status, 'gray'])[1]}>{(LABEL[e.status] ?? [e.status])[0]}</Badge> <span className="muted small">{e.detail}</span>
                  {open === e.id && <pre className="cx-pre">{JSON.stringify(e.payload, null, 2)}</pre>}
                </td>
                <td style={{ textAlign: 'right' }}>
                  {e.contact_id && (
                    <button className="btn small ghost" onClick={() => (onClose(), navigate(`contacts/${e.contact_id}`))}>
                      Contact
                    </button>
                  )}
                  <button className="btn small ghost" onClick={() => setOpen(open === e.id ? null : e.id)}>
                    Daten
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <Empty>No events received yet.</Empty>
      )}
    </Modal>
  );
}

function TriggerMapping({ row, onClose, onDone }: { row: Json; onClose: () => void; onDone: () => void }) {
  const fields = useLoad(() => api.get<Json[]>('/api/custom-fields'), []);
  const [map, setMap] = useState<{ from: string; to: string }[]>(row.mapping ?? []);
  const [tags, setTags] = useState<string[]>(row.tags ?? []);
  const [sample, setSample] = useState('');
  const [preview, setPreview] = useState<Json | null>(null);
  const targets: [string, string][] = [...CONTACT_TARGETS, ...(fields.data ?? []).map((f) => [`custom.${f.key}`, `Feld: ${f.label}`] as [string, string])];
  const run = async () => {
    let payload: unknown;
    if (sample.trim()) {
      try {
        payload = JSON.parse(sample);
      } catch {
        return toastError('The example is not valid JSON');
      }
    }
    const r = await act(() => api.post(`/api/composio/triggers/${row.id}/preview`, { mapping: map, ...(payload ? { payload } : {}) }));
    if (r) setPreview(r);
  };
  return (
    <Modal
      title={`Fields: ${row.name}`}
      onClose={onClose}
      wide
      footer={
        <button className="btn" onClick={async () => (await act(() => api.patch(`/api/composio/triggers/${row.id}`, { mapping: map, tags }), "Saved")) && onDone()}>
          Save
        </button>
      }
    >
      <p className="muted small">Blank = detect automatically (first email address, phone number, and name in the event). Use dot paths, such as <code>customer.email</code> or <code>answers.0.email</code>.</p>
      {map.map((m, i) => (
        <div key={i} className="row" style={{ marginBottom: 6 }}>
          <div className="grow">
            <Input value={m.from} onChange={(v) => setMap(map.map((x, j) => (j === i ? { ...x, from: v } : x)))} placeholder="Event path" list="cx-paths" />
          </div>
          <div className="grow">
            <Select value={m.to} onChange={(v) => setMap(map.map((x, j) => (j === i ? { ...x, to: v } : x)))} placeholder="Contact field" options={targets} />
          </div>
          <button className="icon-btn" aria-label="Remove" onClick={() => setMap(map.filter((_, j) => j !== i))}>
            ✕
          </button>
        </div>
      ))}
      <datalist id="cx-paths">
        {(preview?.paths ?? []).map((p: Json) => (
          <option key={p.path} value={p.path}>
            {p.sample}
          </option>
        ))}
      </datalist>
      <button className="btn small secondary" onClick={() => setMap([...map, { from: '', to: 'email' }])}>
        + Zuordnung
      </button>
      <Field label="Tags for the contact">
        <TagInput value={tags} onChange={setTags} />
      </Field>
      <Field label="Example event (optional JSON)" hint="Blank = use the most recently received event.">
        <Textarea value={sample} onChange={setSample} rows={4} />
      </Field>
      <button className="btn small secondary" onClick={() => void run()}>
        Preview
      </button>
      {preview && (
        <p className="small">
          {preview.ok ? <Badge tone="green">Contact</Badge> : <Badge tone="yellow">No contact</Badge>} <code>{JSON.stringify(preview.contact)}</code>
        </p>
      )}
    </Modal>
  );
}

// --- KI & MCP: allow-list, test, calls ----------------------------------------------------------------------

function ComposioAi() {
  const session = useSession();
  const st = useLoad(() => api.get<Json>('/api/composio'), []);
  const calls = useLoad(() => api.get<Json[]>('/api/composio/calls'), []);
  const [allow, setAllow] = useState<string[] | null>(null);
  useEffect(() => {
    if (st.data && allow === null) setAllow(st.data.allow ?? []);
  }, [st.data]);
  if (!st.data || allow === null) return <Spinner />;
  if (!st.data.configured) return <Empty>Set up Composio first (Composio apps tab).</Empty>;
  const active = (st.data.connections as Conn[]).filter((c) => c.status === 'active');
  const dirty = JSON.stringify(allow) !== JSON.stringify(st.data.allow ?? []);
  const orphan = allow.filter((a) => !a.endsWith(':*') && !active.some((c) => a.toLowerCase().startsWith(`${c.toolkit.replace(/-/g, '_')}_`)));
  return (
    <div className="cx">
      <div className="card" data-tour="apps-ai-allow">
        <h2>AI & MCP permissions</h2>
        <p className="muted small">
          The AI assistant (“Run AI agent with apps” step) and MCP clients such as Claude or Codex can run only these app actions through <code>ghl_app_action</code>. Workflows using “Run app action” do not require permission here.
        </p>
        {active.length ? (
          active.map((c) => <AllowApp key={c.id} conn={c} allow={allow} setAllow={setAllow} />)
        ) : (
          <p className="muted">Connect an app first.</p>
        )}
        {orphan.length > 0 && (
          <div className="chips" style={{ marginTop: 8 }}>
            <span className="muted small">Weitere Freigaben:</span>
            {orphan.map((a) => (
              <span key={a} className="chip on">
                {a}
                <button className="icon-btn" aria-label={`Remove ${a}`} onClick={() => setAllow(allow.filter((x) => x !== a))}>
                  ✕
                </button>
              </span>
            ))}
          </div>
        )}
        <p>
          <button className="btn" disabled={!dirty} onClick={async () => (await act(() => api.put('/api/composio/allow', { allow }), 'Permissions saved')) && st.reload()}>
            Save
          </button>
        </p>
      </div>
      <AiTest />
      <div className="card" data-tour="apps-ai-mcp">
        <h2>MCP: Claude & Codex across apps</h2>
        <p className="muted small">
          HyperLevel’s MCP server (<code>{location.origin}/mcp</code>; find keys under Settings → API & Webhooks or Agency → API & MCP) provides <code>ghl_app_action</code>: <code>mode: "search"</code> finds permitted actions and their inputs; <code>mode: "execute"</code> runs one in the sub-account
          associated with the key or the supplied <code>location_id</code>.
        </p>
        <CodeBox text={`{"location_id": "${session.locationId}", "mode": "execute", "tool": "SLACK_SEND_MESSAGE", "arguments": {"channel": "#vertrieb", "text": "Neuer Lead!"}}`} />
      </div>
      <div className="card">
        <h2>Letzte Aufrufe</h2>
        {calls.data?.length ? (
          <div className="cx-table">
            <table className="t">
              <tbody>
                {calls.data.slice(0, 25).map((c) => (
                  <tr key={c.id}>
                    <td className="small" style={{ whiteSpace: 'nowrap' }}>{dt(c.created_at)}</td>
                    <td>
                      <code>{c.tool}</code> <span className="muted small">via {({ workflow: "workflow", ui: 'UI', api: 'API', mcp: 'MCP', ai: "AI" } as Json)[c.source] ?? c.source}</span>
                      {c.error && <div className="small" style={{ color: 'var(--red)' }}>{clip(c.error, 160)}</div>}
                    </td>
                    <td>{c.ok ? <Badge tone="green">OK</Badge> : <Badge tone="red">Error</Badge>}</td>
                    <td className="muted small">{c.ms} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">No app actions have run yet.</p>
        )}
      </div>
    </div>
  );
}

function AllowApp({ conn, allow, setAllow }: { conn: Conn; allow: string[]; setAllow: (v: string[]) => void }) {
  const all = `${conn.toolkit}:*`;
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Json[] | null>(null);
  const mine = allow.filter((a) => !a.endsWith(':*'));
  const search = async () => {
    const r = await act(() => api.get<{ items: Json[] }>(`/api/composio/tools?toolkit=${encodeURIComponent(conn.toolkit)}&search=${encodeURIComponent(q)}`));
    if (r) setFound(r.items.slice(0, 15));
  };
  return (
    <div className="cx-allow">
      <div className="cx-allow-head">
        <AppLogo src={conn.logo} name={conn.toolkit_name} size={24} />
        <strong>{conn.toolkit_name}</strong>
        <Check checked={allow.includes(all)} onChange={(on) => setAllow(on ? [...allow, all] : allow.filter((a) => a !== all))} label="All actions" />
      </div>
      {!allow.includes(all) && (
        <>
          <div className="chips">
            {mine
              .filter((a) => a.toLowerCase().startsWith(`${conn.toolkit.replace(/-/g, '_')}_`))
              .map((a) => (
                <span key={a} className="chip on">
                  {a}
              <button className="icon-btn" aria-label={`Remove ${a}`} onClick={() => setAllow(allow.filter((x) => x !== a))}>
                    ✕
                  </button>
                </span>
              ))}
          </div>
          <div className="row" style={{ alignItems: 'center', marginTop: 6 }}>
            <div className="grow">
              <Input value={q} onChange={setQ} placeholder="Search actions, e.g. “send message”" onKeyDown={(e) => e.key === 'Enter' && void search()} />
            </div>
            <button className="btn small secondary" onClick={() => void search()}>
              Search
            </button>
          </div>
          {found && (
            <div className="cx-found">
              {found.length ? (
                found.map((t) => (
                  <div key={t.slug} className="cx-found-row">
                    <span>
                      <code>{t.slug}</code> <span className="muted small">{clip(t.description, 100)}</span>
                    </span>
                    {allow.includes(t.slug) ? (
                      <Badge tone="green">approved</Badge>
                    ) : (
                      <button className="btn small" onClick={() => setAllow([...allow, t.slug])}>
                        + Freigeben
                      </button>
                    )}
                  </div>
                ))
              ) : (
                <p className="muted small">Nothing found.</p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function AiTest() {
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Json | null>(null);
  return (
    <div className="card" data-tour="apps-ai-test">
      <h2>Try AI with apps</h2>
      <p className="muted small">The AI assistant plans each step, finds permitted actions, and runs them. Each step counts toward the monthly AI limit, and actions take effect in the app.</p>
      <Field label="Task">
        <Textarea value={prompt} onChange={setPrompt} rows={3} placeholder="For example, post a short summary of today’s new leads in Slack #sales." />
      </Field>
      <button
        className="btn"
        disabled={!prompt.trim() || busy}
        onClick={async () => {
          setBusy(true);
          setRes((await act(() => api.post('/api/composio/ai', { prompt }))) ?? null);
          setBusy(false);
        }}
      >
        {busy ? "Running …" : "Run"}
      </button>
      {res && (
        <div className="cx-agent">
          <ol className="small">
            {res.steps.map((s: Json, i: number) => (
              <li key={i}>
                <strong>{s.action === 'search' ? "Search" : s.action === 'execute' ? `Action ${s.tool}` : 'Response'}</strong> {s.ok === false && <Badge tone="red">Error</Badge>} <span className="muted">{clip(s.detail, 240)}</span>
              </li>
            ))}
          </ol>
          <p>{res.answer}</p>
        </div>
      )}
    </div>
  );
}

// --- Agency → Integrations → Setup -------------------------------------------------------------------------

export function ComposioAgencySetup() {
  const s = useLoad(() => api.get<Json>('/api/agency/composio'), []);
  const [key, setKey] = useState('');
  const [test, setTest] = useState<Json | null>(null);
  if (!s.data) return <Spinner />;
  const v = s.data;
  return (
    <div className="card" style={{ flex: '1 1 340px' }} data-tour="composio-agency">
      <h2>Composio (250+ Apps) <SignupLink id="composio" /></h2>
      <p className="muted small">
        One project key from <a href="https://composio.dev" target="_blank" rel="noopener">composio.dev</a> serves all sub-accounts: connect Slack, Notion, HubSpot, Shopify, Google Sheets, and more with managed sign-in. Each sub-account connects its own accounts; a sub-account can also use its own key.
      </p>
      <Field label="API key" hint="Composio → Settings → API Keys (project key). Stored encrypted.">
        <Input type="password" value={key} onChange={setKey} autoComplete="off" placeholder={v.key_set ? `•••••••• ${v.key_hint} (${v.source === 'env' ? 'from environment' : 'saved'})` : 'ak_…'} />
      </Field>
      <div className="row" style={{ gap: 6 }}>
        <button className="btn" disabled={!key} onClick={async () => (await act(() => api.put('/api/agency/composio', { api_key: key }), "Saved")) && (setKey(''), s.reload())}>
          Save
        </button>
        {v.key_set && (
          <button className="btn secondary" onClick={async () => setTest((await act(() => api.post('/api/agency/composio/test'))) ?? null)}>
            Test connection
          </button>
        )}
        {v.key_set && v.source !== 'env' && (
          <button className="btn ghost" onClick={async () => confirmAsk('Remove the agency Composio key? Apps connected by sub-accounts will stop working.') && (await act(() => api.del('/api/agency/composio'), "Removed")) && s.reload()}>
            Remove
          </button>
        )}
      </div>
      {test && (
        <p className="small">
          <Badge tone="green">Connected</Badge> {test.auth_configs} auth configurations{test.webhook ? (test.webhook.exists ? (test.webhook.ours ? ' · Webhook points to HyperLevel' : ' · Webhook points to another address') : ' · no webhook yet') : ''}
        </p>
      )}
      <p className="muted small">
        {v.connections} connected apps across {v.locations} sub-accounts{v.overrides ? ` · ${v.overrides} sub-account(s) with their own key` : ''}. App events arrive at <code>{v.webhook_url}</code>; HyperLevel sets up the webhook when the first event is subscribed.
      </p>
    </div>
  );
}

// --- Workflow editor parts ----------------------------------------------------------------------------------

/** Step “Run app action (Composio)”: app → action (searchable) → form from the action's schema → result mapping. */
export function ComposioActionStep({ step, set, customFields }: { step: Json; set: (p: Json) => void; customFields: Json[] }) {
  const conns = useLoad(() => api.get<Conn[]>('/api/composio/connections').catch(() => [] as Conn[]), []);
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setTerm(q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);
  const toolkit = step.toolkit ?? '';
  const tools = useLoad(() => (toolkit ? api.get<{ items: Json[] }>(`/api/composio/tools?toolkit=${encodeURIComponent(toolkit)}${term ? `&search=${encodeURIComponent(term)}` : ''}`) : Promise.resolve({ items: [] })), [toolkit, term]);
  const tool = useLoad(() => (step.tool ? api.get<Json>(`/api/composio/tools/${encodeURIComponent(step.tool)}`) : Promise.resolve(null)), [step.tool]);
  const active = (conns.data ?? []).filter((c) => c.status === 'active');
  const map: { from: string; to: string }[] = step.map ?? [];
  const targets: [string, string][] = [...CONTACT_TARGETS.filter(([k]) => !['name', 'tags'].includes(k)), ...customFields.map((f) => [`custom.${f.key}`, `Feld: ${f.label}`] as [string, string])];
  if (!conns.data) return <Spinner />;
  if (!active.length && !step.tool)
    return (
      <p className="muted">
        No apps connected yet.{' '}
        <a href="/app/apps/composio" onClick={(e) => (e.preventDefault(), navigate('apps/composio'))}>
        Apps → Composio apps
        </a>
      </p>
    );
  return (
    <>
      <Field label="App">
        <Select value={toolkit} onChange={(v) => set({ toolkit: v, tool: '', arguments: {} })} placeholder="choose…" options={active.map((c) => [c.toolkit, c.toolkit_name] as [string, string])} />
      </Field>
      {toolkit && (
        <Field label="Action" hint={step.tool ? undefined : 'Search, e.g. “send,” “create,” or “row”'}>
          <Input value={q} onChange={setQ} placeholder="Search actions…" />
          <div className="cx-pick">
            {(tools.data?.items ?? []).slice(0, 30).map((t) => (
              <button key={t.slug} type="button" className={`cx-pick-row${t.slug === step.tool ? ' on' : ''}`} onClick={() => set({ tool: t.slug, arguments: {} })}>
                <strong>{t.name}</strong> <span className="muted small">{clip(t.description, 90)}</span>
              </button>
            ))}
            {tools.data && !tools.data.items.length && <span className="muted small">Nothing found.</span>}
          </div>
        </Field>
      )}
      {step.tool && (
        <>
          <p className="small">
            Selected: <code>{step.tool}</code> {tool.data && !tool.data.connected && <Badge tone="yellow">App not connected</Badge>}
          </p>
          {tool.error ? <p className="muted small">{tool.error}</p> : !tool.data ? <Spinner /> : <SchemaForm schema={tool.data.input_parameters} values={step.arguments ?? {}} onChange={(v) => set({ arguments: v })} />}
          <h4 className="integ-h">Map the result (optional)</h4>
          <p className="muted small">
            Map an output path to a contact field, for example <code>id</code> → a custom field. Later steps can read the result as <code>{'{{event.app_result.<path>}}'}</code>.
          </p>
          {map.map((m, i) => (
            <div key={i} className="row" style={{ marginBottom: 6 }}>
              <div className="grow">
                <Input value={m.from} onChange={(v) => set({ map: map.map((x, j) => (j === i ? { ...x, from: v } : x)) })} placeholder="e.g. data.id" />
              </div>
              <div className="grow">
                <Select value={m.to} onChange={(v) => set({ map: map.map((x, j) => (j === i ? { ...x, to: v } : x)) })} placeholder="Contact field" options={targets} />
              </div>
              <button className="icon-btn" aria-label="Remove" onClick={() => set({ map: map.filter((_, j) => j !== i) })}>
                ✕
              </button>
            </div>
          ))}
          <button type="button" className="btn small secondary" onClick={() => set({ map: [...map, { from: '', to: '' }] })}>
            + Zuordnung
          </button>
          <p className="muted small">Errors (for example, an app rejection) appear in the contact timeline. Temporary Composio outages are retried automatically. “Stop on error” in workflow settings ends the workflow after a failure.</p>
        </>
      )}
    </>
  );
}

/** Step “AI agent with apps”: a task for the AI that may use the allow-listed app actions. */
export function ComposioAiStep({ step, set, customFields }: { step: Json; set: (p: Json) => void; customFields: Json[] }) {
  return (
    <>
      <Field label="AI task" hint="The AI can use only actions allowed under Apps → AI & MCP.">
        <Textarea value={step.prompt} onChange={(v) => set({ prompt: v })} rows={5} placeholder="For example, create a HubSpot deal for {{contact.name}} ({{contact.email}}) and post it in Slack #sales." />
      </Field>
      <MergeHint />
      <Field label="Save response to (optional)">
        <Select value={step.save_field} onChange={(v) => set({ save_field: v })} placeholder="Do not save" options={customFields.map((f) => [`custom.${f.key}`, `Field: ${f.label}`] as [string, string])} />
      </Field>
    </>
  );
}

/** Trigger filter for “App event (Composio).” */
export function ComposioTriggerFilter({ config, set }: { config: Json; set: (p: Json) => void }) {
  const list = useLoad(() => api.get<{ items: Json[] }>('/api/composio/triggers').catch(() => ({ items: [] as Json[] })), []);
  const items = list.data?.items ?? [];
  const opts = useMemo(() => items.map((r) => [r.id, `${r.toolkit_name}: ${r.name}`] as [string, string]), [items]);
  return (
    <>
      <Field label="App event">
        <Select value={config.subscription_id} onChange={(v) => set({ subscription_id: v })} placeholder="Any app event" options={opts} />
      </Field>
      <p className="muted small">
        {items.length ? '' : 'No app events subscribed yet. '}
        <a href="/app/apps/events" onClick={(e) => (e.preventDefault(), navigate('apps/events'))}>
          Apps → App events
        </a>{' '}
        — event fields are available as <code>{'{{event.<field>}}'}</code>, along with <code>{'{{event.app}}'}</code> and <code>{'{{event.trigger}}'}</code>.
      </p>
    </>
  );
}
