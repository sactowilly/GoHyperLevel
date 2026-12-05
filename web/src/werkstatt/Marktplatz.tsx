import { useEffect, useState } from 'react';
import { api, ago, d as dateOnly } from '../api';
import { Icon } from '../icons';
import { ScreenshotPicker } from '../pages/Feedback';
import { Badge, Check, Empty, Field, Link, Modal, PageHead, Select, Spinner, Textarea, act, confirmAsk, navigate, useLoad, useRoute } from '../ui';
import { PluginFrame } from './PluginFrame';
import { NAMES, PluginIcon, refreshPlugins } from './shared';
import { ConsentModal, RISK, ScopeList, type ScopeInfo } from './scopes';
import { ProMark } from './badges';
import { BoardShelf } from '../boards/Shelf';

/** The Marktplatz: discover plugins (categories, search), look at them live with sample data, install per sub-account with a consent screen. */

interface Card {
  id: string;
  name: string;
  icon: string;
  description: string;
  category: string;
  category_label: string;
  version: string;
  scopes: ScopeInfo[];
  risk: 'low' | 'medium' | 'high';
  has_ui: boolean;
  has_actions: boolean;
  has_jobs: boolean;
  installs: number;
  rating: number | null;
  reviews: number;
  votes: number;
  screenshots: string[];
  installed: boolean;
  installed_scope: 'private' | 'location' | null;
  enabled: boolean;
  update_available: boolean;
  killed: boolean;
  in_core: boolean;
  core_version: string;
  published_at: string | null;
  owner?: { user: string; location: string };
}
interface Entries {
  page: { title: string } | null;
  panels: { id: string; on: string; title: string }[];
  widgets: { id: string; title: string }[];
  actions: { id: string; label: string }[];
  jobs: { id: string; label: string }[];
}
interface Detail extends Card {
  entries: Entries;
  changelog: { version: string; changelog: string; at: string }[];
  update: { from: string; to: string; changelog: { version: string; changelog: string; at: string }[]; new_scopes: { key: string; label: string; risk: string }[] } | null;
  my_review: { rating: number; body: string } | null;
  can_review: boolean;
}
interface Catalogue {
  plugins: Card[];
  categories: { key: string; label: string; count: number }[];
  can_install: boolean;
}
interface Review {
  id: string;
  rating: number;
  body: string;
  mine: boolean;
  author: string;
  updated_at: string;
}

export function Stars({ value, count }: { value: number | null; count?: number }) {
  if (value === null) return <span className="muted small">No ratings yet</span>;
  return (
    <span className="wk-stars" aria-label={`${value} out of 5 stars`}>
      <span aria-hidden>{'★'.repeat(Math.round(value))}{'☆'.repeat(5 - Math.round(value))}</span> <span className="muted small">{value.toLocaleString('en-US')}{count !== undefined ? ` (${count})` : ''}</span>
    </span>
  );
}

export function MarktplatzPage() {
  const route = useRoute();
  return route[1] ? <MarktDetail id={route[1]} /> : <MarktList />;
}

function MarktList() {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [sort, setSort] = useState('popular');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQuery(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const l = useLoad(() => api.get<Catalogue>(`/api/marktplatz?${new URLSearchParams({ q: query, category: cat, sort })}`), [query, cat, sort]);
  const d = l.data;
  return (
    <>
      <PageHead title={NAMES.marktplatz} sub="Plugins from the agency and community. Try them live with sample data and install them for your sub-account.">
        <Link to="werkstatt" className="btn secondary">
          <Icon name="hammer" size={14} /> {NAMES.werkstatt}
        </Link>
      </PageHead>
      <div className="mk-bar" data-tour="mk-search">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search plugins…" aria-label="Search plugins" />
        <Select
          value={sort}
          onChange={setSort}
          options={[
            ['popular', 'Most popular'],
            ['rating', 'Highest rated'],
            ['new', "Newest"],
          ]}
        />
      </div>
      <div className="chips" data-tour="mk-categories" style={{ marginBottom: 14 }}>
        <button className={`chip${cat === '' ? ' on' : ''}`} onClick={() => setCat('')}>
          All
        </button>
        {(d?.categories ?? []).map((c) => (
          <button key={c.key} className={`chip${cat === c.key ? ' on' : ''}`} onClick={() => setCat(c.key)} disabled={!c.count && cat !== c.key}>
            {c.label} <b>{c.count}</b>
          </button>
        ))}
      </div>
      <BoardShelf />
      {l.loading && !d ? (
        <Spinner />
      ) : !d?.plugins.length ? (
        <Empty tour="mk-empty">{query || cat ? "Nothing found." : `Nothing has been published in ${NAMES.marktplatz} yet. Admins publish plugins from ${NAMES.werkstatt} after they have been reviewed.`}</Empty>
      ) : (
        <div className="mk-grid" data-tour="mk-grid">
          {d.plugins.map((p) => (
            <MarktCard key={p.id} p={p} />
          ))}
        </div>
      )}
    </>
  );
}

function MarktCard({ p }: { p: Card }) {
  return (
    <Link to={`marktplatz/${p.id}`} className="card mk-card" tour="mk-card">
      {p.screenshots[0] && <img className="mk-shot" src={p.screenshots[0]} alt="" loading="lazy" />}
      <div className="row" style={{ flexWrap: 'nowrap', gap: 10 }}>
        <span className="wk-ico">
          <PluginIcon name={p.icon} size={20} />
        </span>
        <div className="grow">
          <strong>{p.name}</strong>
          <div className="muted small">{p.category_label}</div>
        </div>
      </div>
      <p className="mk-desc">{p.description}</p>
      <div className="mk-meta">
        <Stars value={p.rating} count={p.reviews} />
        <span className="muted small">{p.installs} installation{p.installs === 1 ? '' : 's'}</span>
      </div>
      <div className="wk-badges">
        {p.installed && <Badge tone="green">Installed</Badge>}
        {p.update_available && <Badge tone="yellow">Update</Badge>}
        {p.in_core && <Badge tone="purple">{NAMES.inCore}</Badge>}
        {p.killed && <Badge tone="red">Disabled</Badge>}
        <Badge tone={RISK[p.risk]?.tone ?? 'gray'}>Risk: {RISK[p.risk]?.label ?? p.risk}</Badge>
      </div>
    </Link>
  );
}

// --- detail -----------------------------------------------------------------------------------------------------------------

function MarktDetail({ id }: { id: string }) {
  const r = useLoad(() => api.get<Detail>(`/api/marktplatz/${id}`), [id]);
  const reviews = useLoad(() => api.get<Review[]>(`/api/marktplatz/${id}/reviews`).catch(() => [] as Review[]), [id]);
  const mgmt = useLoad(() => api.get<{ can_manage: boolean }>(`/api/plugins/${id}`).catch(() => null), [id]);
  const me = useLoad(() => api.get<{ admin: boolean }>('/api/werkstatt/me'), []);
  const cat = useLoad(() => api.get<Catalogue>('/api/marktplatz'), []);
  const [modal, setModal] = useState<'install' | 'update' | 'shot' | null>(null);
  const [tab, setTab] = useState('');
  const p = r.data;
  if (r.loading && !p) return <Spinner />;
  if (!p) return <Empty action={<Link to="marktplatz">Back to {NAMES.marktplatz}</Link>}>{r.error || "Plugin not found."}</Empty>;
  const admin = !!me.data?.admin;
  const manage = !!mgmt.data?.can_manage || admin;
  const entries = [
    ...(p.entries.page ? [{ key: 'page', label: p.entries.page.title }] : []),
    ...p.entries.widgets.map((w) => ({ key: `widget:${w.id}`, label: `Widget: ${w.title}` })),
    ...p.entries.panels.map((x) => ({ key: `panel:${x.id}`, label: `Panel: ${x.title}` })),
  ];
  const entry = entries.find((e) => e.key === tab)?.key ?? entries[0]?.key;
  const reload = () => {
    void r.reload();
    void reviews.reload();
    void refreshPlugins();
  };
  return (
    <div className="mk-detail">
      <p>
        <Link to="marktplatz">← {NAMES.marktplatz}</Link>
      </p>
      <div className="mk-head">
        <span className="wk-ico big">
          <PluginIcon name={p.icon} size={30} />
        </span>
        <div className="grow">
          <h1 style={{ margin: 0 }}>{p.name}</h1>
          <div className="muted">
            {p.category_label} · Version {p.version}
            {p.published_at ? ` · published ${dateOnly(p.published_at)}` : ''}
          </div>
          <div className="mk-meta">
            <Stars value={p.rating} count={p.reviews} />
            <span className="muted small">{p.installs} installation{p.installs === 1 ? '' : 's'}</span>
            {p.votes > 0 && <span className="muted small">{p.votes} votes from the wishlist</span>}
          </div>
        </div>
        <div className="actions" data-tour="mk-install">
          {p.in_core ? (
            <Badge tone="purple">{NAMES.inCore} (from {p.core_version})</Badge>
          ) : p.installed ? (
            <>
              <Badge tone="green">{p.installed_scope === 'private' ? 'Installed for you only' : 'Installed for the sub-account'}</Badge>
              {p.update_available && (
                <button className="btn" onClick={() => setModal('update')}>
                  Update to {p.update?.to}
                </button>
              )}
              <Link to={`werkstatt/plugins/${p.id}`} className="btn secondary">
                Manage
              </Link>
            </>
          ) : (
            !p.killed && (
              <button className="btn" onClick={() => setModal('install')}>
                <Icon name="download" size={14} /> Install
              </button>
            )
          )}
        </div>
      </div>
      {p.killed && <div className="card notice-card">This plugin was disabled because of repeated errors and cannot be installed.</div>}
      <p style={{ whiteSpace: 'pre-wrap' }}>{p.description}</p>

      {(p.screenshots.length > 0 || manage) && (
        <div className="mk-shots" data-tour="mk-shots">
          {p.screenshots.map((s) => (
            <figure key={s}>
              <img src={s} alt={`Screenshot of ${p.name}`} loading="lazy" />
              {manage && (
                <button className="icon-btn" aria-label="Remove image" onClick={() => confirmAsk('Remove image?') && act(() => api.del(s)).then((x) => x && reload())}>
                  ✕
                </button>
              )}
            </figure>
          ))}
          {manage && (
            <div className="mk-shot-add">
              <button className="btn secondary small" onClick={() => setModal('shot')}>
                <Icon name="imageUp" size={13} /> Add image
              </button>
              {admin && (
                <button className="btn secondary small" onClick={() => act(() => api.post(`/api/marktplatz/${p.id}/screenshots/auto`), 'Screenshot captured').then((x) => x && reload())}>
                  Capture automatically
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {entry && (
        <div className="card" data-tour="mk-preview">
          <div className="row" style={{ alignItems: 'center' }}>
            <h3 style={{ margin: 0 }} className="grow">
              Live preview with sample data
            </h3>
            {entries.length > 1 && <Select value={entry} onChange={setTab} options={entries.map((e) => [e.key, e.label] as [string, string])} />}
          </div>
          <p className="muted small">The plugin runs in a sandbox and cannot access your data. Everything below is sample data.</p>
          <PluginFrame key={`${p.id}:${entry}`} pluginId={p.id} entry={entry} demo height={entry === 'page' ? 340 : undefined} title={p.name} />
        </div>
      )}

      <div className="grid2">
        <div className="card">
          <h3>Permissions</h3>
          <ScopeList scopes={p.scopes} />
        </div>
        <div className="card">
          <h3>What's included</h3>
          <ul className="wk-entries">
            {p.entries.page && <li>Page in menu: {p.entries.page.title}</li>}
            {p.entries.panels.map((x) => (
              <li key={x.id}>
                Panel on the {x.on === 'contact' ? "Contact" : 'Deal'} page: {x.title}
              </li>
            ))}
            {p.entries.widgets.map((x) => (
              <li key={x.id}>Dashboard widget: {x.title}</li>
            ))}
            {p.entries.actions.map((x) => (
              <li key={x.id}>Automation step: {x.label}</li>
            ))}
            {p.entries.jobs.map((x) => (
              <li key={x.id}>Scheduled job: {x.label}</li>
            ))}
          </ul>
          {p.changelog.length > 0 && (
            <>
              <h4>Changes</h4>
              <ul className="wk-entries" data-tour="mk-changelog">
                {p.changelog.map((c) => (
                  <li key={c.version}>
                    <strong>{c.version}</strong> {c.changelog || '–'} <span className="muted small">{dateOnly(c.at)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>

      <ReviewsCard p={p} reviews={reviews.data ?? []} admin={admin} onChange={reload} />
      {admin && <AdminCard p={p} onChange={reload} />}

      {modal === 'install' && <InstallModal p={p} canLocation={!!cat.data?.can_install} onClose={() => setModal(null)} onDone={() => (setModal(null), reload())} />}
      {modal === 'update' && p.update && <UpdateModal p={p} onClose={() => setModal(null)} onDone={() => (setModal(null), reload())} />}
      {modal === 'shot' && <ShotModal id={p.id} onClose={() => setModal(null)} onDone={() => (setModal(null), reload())} />}
    </div>
  );
}

function InstallModal({ p, canLocation, onClose, onDone }: { p: Detail; canLocation: boolean; onClose: () => void; onDone: () => void }) {
  const [scope, setScope] = useState(canLocation ? 'location' : 'private');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const r = await act(() => api.post(`/api/marktplatz/${p.id}/install`, { scope, consent: p.scopes.map((s) => s.key) }), `“${p.name}” installed`);
    setBusy(false);
    if (r) onDone();
  };
  return (
    <ConsentModal title={`Install “${p.name}”`} scopes={p.scopes} confirm="Install" busy={busy} onConfirm={go} onClose={onClose}>
      <Field label="Install for" tour="mk-install-scope">
        <Select
          value={scope}
          onChange={setScope}
          options={[
            ...(canLocation ? ([['location', 'the entire sub-account'] as [string, string]] as [string, string][]) : []),
            ['private', 'myself only'],
          ]}
        />
      </Field>
      {!canLocation && <p className="muted small">For the whole sub-account you need the “Settings” permission.</p>}
    </ConsentModal>
  );
}

function UpdateModal({ p, onClose, onDone }: { p: Detail; onClose: () => void; onDone: () => void }) {
  const u = p.update!;
  const added = u.new_scopes.length > 0;
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const r = await act(() => api.post(`/api/marktplatz/${p.id}/update`, { consent: p.scopes.map((s) => s.key) }), `Updated to version ${u.to}`);
    setBusy(false);
    if (r) onDone();
  };
  const changes = (
    <>
      <h4>
        New in {u.to} (previously {u.from})
      </h4>
      <ul className="wk-entries">
        {u.changelog.map((c) => (
          <li key={c.version}>
            <strong>{c.version}</strong> {c.changelog || '–'}
          </li>
        ))}
      </ul>
    </>
  );
  if (added)
    return (
      <ConsentModal title={`Update to ${u.to}`} intro="The new version requests additional permissions:" scopes={p.scopes.filter((s) => u.new_scopes.some((n) => n.key === s.key))} confirm="Update" busy={busy} onConfirm={go} onClose={onClose}>
        {changes}
      </ConsentModal>
    );
  return (
    <Modal
      title={`Update to ${u.to}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={busy} onClick={go}>
            Update
          </button>
        </>
      }
    >
      <p className="muted">No new permissions. Your existing approval still applies.</p>
      {changes}
    </Modal>
  );
}

function ShotModal({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  const [img, setImg] = useState('');
  return (
    <Modal
      title="Add image"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={!img} onClick={async () => (await act(() => api.post(`/api/marktplatz/${id}/screenshots`, { image: img }), 'Image saved')) && onDone()}>
            Save
          </button>
        </>
      }
    >
      <p className="muted small">A screenshot of the plugin in action. You can add up to four images. Do not include real customer data.</p>
      <ScreenshotPicker value={img} onChange={setImg} />
    </Modal>
  );
}

/** “Test and rate” on the plugin's own page: the rating and note are shown to admins before publishing. */
export function RatingCard({ pluginId }: { pluginId: string }) {
  const l = useLoad(() => api.get<Review[]>(`/api/marktplatz/${pluginId}/reviews`).catch(() => [] as Review[]), [pluginId]);
  const mine = (l.data ?? []).find((r) => r.mine);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  useEffect(() => {
    setRating(mine?.rating ?? 0);
    setText(mine?.body ?? '');
  }, [mine?.id, mine?.rating, mine?.body]);
  return (
    <div className="card" data-tour="wk-rating">
      <h3>Test and rate</h3>
      <p className="muted small">Try the plugin and tell us how useful it is. Your rating helps admins decide whether to make it available to more people.</p>
      <div className="mk-review-form">
        <PickStars value={rating} onChange={setRating} />
        <Textarea value={text} onChange={setText} rows={2} placeholder="What works, and what is missing? (optional)" />
        <div className="actions">
          <button className="btn small" disabled={!rating} onClick={async () => (await act(() => api.put(`/api/marktplatz/${pluginId}/reviews`, { rating, body: text }), 'Rating saved')) && void l.reload()}>
            {mine ? 'Update rating' : 'Rate'}
          </button>
        </div>
      </div>
      {(l.data ?? []).length > 0 && (
        <p className="muted small">
          {(l.data ?? []).length} Rating{(l.data ?? []).length === 1 ? '' : 'en'}, Durchschnitt <Stars value={Math.round(((l.data ?? []).reduce((a, r) => a + r.rating, 0) / (l.data ?? []).length) * 10) / 10} />
        </p>
      )}
    </div>
  );
}

function PickStars({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <span className="wk-stars pick" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} className={n <= value ? 'on' : ''} onClick={() => onChange(n)} aria-label={`${n} Stern${n === 1 ? '' : 'e'}`}>
          ★
        </button>
      ))}
    </span>
  );
}

function ReviewsCard({ p, reviews, admin, onChange }: { p: Detail; reviews: Review[]; admin: boolean; onChange: () => void }) {
  const [rating, setRating] = useState(p.my_review?.rating ?? 0);
  const [text, setText] = useState(p.my_review?.body ?? '');
  return (
    <div className="card" data-tour="mk-reviews">
      <h3>Reviews</h3>
      {p.can_review ? (
        <div className="mk-review-form">
          <PickStars value={rating} onChange={setRating} />
          <Textarea value={text} onChange={setText} rows={2} placeholder="How useful is this plugin to you? (optional)" />
          <div className="actions">
            <button className="btn small" disabled={!rating} onClick={async () => (await act(() => api.put(`/api/marktplatz/${p.id}/reviews`, { rating, body: text }), 'Rating saved')) && onChange()}>
              {p.my_review ? 'Update rating' : 'Rate'}
            </button>
            {p.my_review && (
              <button className="btn ghost small" onClick={async () => (await act(() => api.del(`/api/marktplatz/${p.id}/reviews`), 'Rating deleted')) && (setRating(0), setText(''), onChange())}>
                Delete
              </button>
            )}
          </div>
        </div>
      ) : (
        <p className="muted small">Only users who installed the plugin can rate it.</p>
      )}
      {reviews.length === 0 ? (
        <p className="muted">No ratings yet.</p>
      ) : (
        <ul className="mk-reviews">
          {reviews.map((x) => (
            <li key={x.id}>
              <Stars value={x.rating} /> <span className="muted small">{x.author || "Someone"} · {ago(x.updated_at)}</span>
              {admin && !x.mine && (
                <button className="btn ghost small" onClick={() => confirmAsk('Delete rating?') && act(() => api.del(`/api/marktplatz/${p.id}/reviews?review=${x.id}`)).then((r) => r && onChange())}>
                  Delete
                </button>
              )}
              {x.body && <p>{x.body}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// --- curation (admins) ------------------------------------------------------------------------------------------------------------

export interface ReviewRow {
  id: string;
  version: string;
  verdict: 'pass' | 'warn' | 'fail';
  summary: string;
  checks: { id: string; label: string; ok: boolean; note: string; source: 'ai' | 'auto' }[];
  model: string;
  kind?: 'review' | 'second_opinion';
  effort?: { label: string; note: string } | null;
  cost_usd: number;
  by: string;
  created_at: string;
}
const VERDICT = { pass: { label: 'Passed', tone: 'green' as const }, warn: { label: 'Passed with notes', tone: 'yellow' as const }, fail: { label: 'Failed', tone: 'red' as const } };

export function ReviewView({ r, compact }: { r: ReviewRow; compact?: boolean }) {
  const list = (cs: ReviewRow['checks']) => (
    <ul className="mk-checks">
      {cs.map((c) => (
        <li key={c.id} className={c.ok ? 'ok' : 'bad'}>
          <span aria-hidden>{c.ok ? '✓' : '✗'}</span>
          <span>
            <strong>{c.label}</strong>
            <br />
            <span className="muted small">{c.note}{c.source === 'auto' ? ' (automatically checked)' : ''}</span>
          </span>
        </li>
      ))}
    </ul>
  );
  if (compact)
    return (
      <div className="mk-secreview" data-tour="mk-checklist">
        <p>
          <Badge tone={VERDICT[r.verdict].tone}>{VERDICT[r.verdict].label}</Badge> <span className="muted small">{r.model}{r.effort?.label ? ` · Reasoning effort: ${r.effort.label}` : ''}</span>
        </p>
        <p className="small">{r.summary}</p>
        {r.checks.some((c) => !c.ok) && list(r.checks.filter((c) => !c.ok))}
        <details>
          <summary className="small">All {r.checks.length} checklist items</summary>
          {list(r.checks)}
        </details>
      </div>
    );
  return (
    <div className="mk-secreview" data-tour="mk-checklist">
      <p>
        <Badge tone={VERDICT[r.verdict].tone}>{VERDICT[r.verdict].label}</Badge> <span className="muted small">Version {r.version} · {ago(r.created_at)}{r.model ? ` · ${r.model}` : ''}{r.effort?.label ? ` · Reasoning effort: ${r.effort.label}` : ''}</span>
      </p>
      <p>{r.summary}</p>
      <ul className="mk-checks">
        {r.checks.map((c) => (
          <li key={c.id} className={c.ok ? 'ok' : 'bad'}>
            <span aria-hidden>{c.ok ? '✓' : '✗'}</span>
            <span>
              <strong>{c.label}</strong>
              <br />
              <span className="muted small">{c.note}{c.source === 'auto' ? ' (automatically checked)' : ''}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AdminCard({ p, onChange }: { p: Detail; onChange: () => void }) {
  const l = useLoad(() => api.get<ReviewRow[]>(`/api/marktplatz/${p.id}/security-reviews`), [p.id]);
  return (
    <div className="card">
      <h3>For admins</h3>
      {p.owner && (
        <p className="muted small">
          Built by {p.owner.user} ({p.owner.location}).
        </p>
      )}
      {l.data?.[0] ? <ReviewView r={l.data[0]} /> : <p className="muted">No security review saved.</p>}
      <div className="actions">
        <button className="btn danger small" onClick={() => confirmAsk(`Remove “${p.name}” from ${NAMES.marktplatz}? Existing installations will continue to work.`) && act(() => api.post(`/api/marktplatz/${p.id}/unpublish`), 'Removed from marketplace').then((x) => x && (onChange(), navigate('marktplatz')))}>
          Remove from {NAMES.marktplatz}
        </button>
      </div>
    </div>
  );
}

interface PublishCheck {
  version: { id: string; version: string } | null;
  review: ReviewRow | null;
  second_opinion: ReviewRow | null;
  comparison: { agree: boolean; differing: string[] } | null;
  second_state: { pro: boolean; available: boolean; reason: string; required: boolean; model: string; done: boolean } | null;
  license: { pro: boolean };
}

/**
 * Publishing: an AI security review with a checklist first, then (Pro) the second opinion of another top model, then
 * the admin's own approval. A failed review blocks, one with hints needs an explicit "ich habe sie gelesen". Both verdicts
 * show side by side, with what differs.
 */
export function PublishModal({ plugin, onClose, onDone }: { plugin: { id: string; name: string; version: string }; onClose: () => void; onDone: () => void }) {
  const [review, setReview] = useState<ReviewRow>();
  const [check, setCheck] = useState<PublishCheck>();
  const [busy, setBusy] = useState(false);
  const [approve, setApprove] = useState(false);
  const [warned, setWarned] = useState(false);
  const load = async () => setCheck(await api.get<PublishCheck>(`/api/marktplatz/${plugin.id}/publish-check`).catch(() => undefined));
  useEffect(() => void load(), [plugin.id]);
  const run = async () => {
    setBusy(true);
    const r = await act(() => api.post<ReviewRow>(`/api/marktplatz/${plugin.id}/security-review`, {}));
    setBusy(false);
    if (r) {
      setReview(r);
      setApprove(false);
      setWarned(false);
      void load();
    }
  };
  const second = async () => {
    setBusy(true);
    const r = await act(() => api.post<PublishCheck>(`/api/marktplatz/${plugin.id}/second-opinion`, {}));
    setBusy(false);
    if (r) {
      setCheck(r);
      setWarned(false);
    }
  };
  const so = check?.second_opinion ?? null;
  const st = check?.second_state ?? null;
  const worst = review?.verdict === 'fail' || so?.verdict === 'fail' ? 'fail' : review?.verdict === 'warn' || so?.verdict === 'warn' ? 'warn' : 'pass';
  const missingSecond = !!st && st.required && st.available && !so;
  const publish = async () => {
    if (!review) return;
    setBusy(true);
    const r = await act(() => api.post(`/api/marktplatz/${plugin.id}/publish`, { review_id: review.id, approve: true, accept_warnings: worst === 'warn' ? warned : undefined }), `“${plugin.name}” is now in ${NAMES.marktplatz}`);
    setBusy(false);
    if (r) onDone();
  };
  return (
    <Modal
      title={`Publish “${plugin.name}” in ${NAMES.marktplatz}`}
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          {review && (
            <button className="btn secondary" disabled={busy} onClick={run}>
              Run review again
            </button>
          )}
          {review ? (
            <button className="btn" data-tour="mk-publish-ok" disabled={busy || worst === 'fail' || !approve || (worst === 'warn' && !warned) || missingSecond} onClick={publish}>
              <Icon name="store" size={14} /> Publish
            </button>
          ) : (
            <button className="btn" disabled={busy} onClick={run}>
              <Icon name="shieldOk" size={14} /> {busy ? 'AI is reviewing…' : 'Start security review'}
            </button>
          )}
        </>
      }
    >
      {!review ? (
        <>
          <p>
            Before a plugin is visible to everyone, AI reviews it against a checklist (data exfiltration, prohibited access, excessive permissions, and reliability). Automated code checks can also lower the verdict. You make the final decision.
          </p>
          <p className="muted small">Reviewing version {plugin.version} uses some AI budget and runs only with a top-tier model.</p>
          <p className="muted small">
            Second opinion from another top-tier model <ProMark />: {st?.pro === false ? 'a Pro license is required.' : st?.available ? `available (${st.model}) – request it after the first review.` : st?.reason || 'available after the first review.'}
          </p>
        </>
      ) : (
        <>
          <div className={so ? 'wk-review-cmp' : ''}>
            <div>
              {so && <h4>Security review</h4>}
              <ReviewView r={review} compact={!!so} />
            </div>
            {so && (
              <div>
                <h4>
                  Second opinion <ProMark />
                </h4>
                <ReviewView r={so} compact />
              </div>
            )}
          </div>
          {check?.comparison && <p className={check.comparison.agree ? 'muted small' : 'small'}>{check.comparison.agree ? 'Both reviews reached the same verdict.' : `The reviews differ${check.comparison.differing.length ? ` on ${check.comparison.differing.join(', ')}.` : ' in their verdicts.'}`}</p>}
          {st && !so && (
            <div className="card wk-gate ok" data-tour="mk-second-opinion">
              <strong>
                Second opinion <ProMark /> {st.required && st.available ? '– required before publishing' : ''}
              </strong>
              <span className="small">{st.available ? `The same checklist, independently completed by ${st.model} – a different model from the one that wrote and first reviewed the plugin.` : st.reason}</span>
              {st.available && (
                <div className="actions">
                  <button className="btn secondary small" disabled={busy} onClick={second}>
                    {busy ? 'The second model is reviewing…' : 'Request second opinion'}
                  </button>
                </div>
              )}
            </div>
          )}
          {worst === 'fail' ? (
            <div className="card notice-card">Review failed. The plugin cannot be published. Update it and run the review again.</div>
          ) : (
            <>
              {worst === 'warn' && <Check checked={warned} onChange={setWarned} label="I have read the notes and accept them." />}
              <Check checked={approve} onChange={setApprove} label={`I approve this plugin for ${NAMES.marktplatz}. It will be visible and installable for all sub-accounts.`} />
            </>
          )}
        </>
      )}
    </Modal>
  );
}
