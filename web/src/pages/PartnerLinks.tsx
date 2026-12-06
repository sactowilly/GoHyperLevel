import { useEffect, useMemo, useState } from 'react';
import { api, d } from '../api';
import { Icon } from '../icons';
import { PARTNER_HINT, refreshReferrals } from '../referrals';
import { useSession } from '../session';
import { Badge, Check, Empty, Spinner, act, confirmAsk, useLoad } from '../ui';

/**
 * Agency → partner links: which “Create account” link each provider gets – the maintainer's partner link
 * (REFERRAL_DEFAULTS), one from PGHL_REFERRALS, your own, or the plain sign-up page – plus click counts.
 * Server: server/modules/referrals.ts, docs/referrals.md.
 */

interface Row {
  id: string;
  name: string;
  category: string;
  signup: string | null;
  default_url: string | null;
  env_url: string | null;
  override: string | null;
  url: string | null;
  is_referral: boolean;
  source: 'agency' | 'env' | 'default' | 'signup' | null;
  go: string | null;
  clicks: number;
  partner_clicks: number;
  last_click_on: string | null;
}
interface Overview {
  enabled: boolean;
  disabled_by_env: boolean;
  env_set: boolean;
  env_invalid: boolean;
  categories: string[];
  total_clicks: number;
  providers: Row[];
}

const SOURCE: Record<string, string> = { agency: 'Custom link', env: 'PGHL_REFERRALS', default: 'HyperLevel partner link', signup: 'Sign-up page' };
/** Whose partner link is active right now. */
const BY: Record<string, string> = { agency: 'custom', env: 'server', default: 'HyperLevel' };
const host = (u: string) => {
  try {
    const x = new URL(u);
    return `${x.host}${x.pathname === '/' ? '' : x.pathname}${x.search}`;
  } catch {
    return u;
  }
};

function Ext({ url }: { url: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="pl-url" title={url}>
      {host(url)}
    </a>
  );
}

/** What applies when there is no own link: env first, then the maintainer default, then the sign-up page. */
function Fallback({ r }: { r: Row }) {
  if (r.env_url !== null)
    return r.env_url ? (
      <>
        <Ext url={r.env_url} /> <span className="muted small">PGHL_REFERRALS</span>
      </>
    ) : (
      <span className="muted small">Sign-up page (PGHL_REFERRALS)</span>
    );
  if (r.default_url)
    return (
      <>
        <Ext url={r.default_url} /> <span className="muted small">HyperLevel partner link</span>
      </>
    );
  return r.signup ? (
      <>
        <Ext url={r.signup} /> <span className="muted small">No partner link</span>
    </>
  ) : (
    <span className="muted small">No link available</span>
  );
}

export function PartnerLinks() {
  const brand = useSession().branding.name;
  const s = useLoad(() => api.get<Overview>('/api/agency/referrals'), []);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const saved = useMemo(() => Object.fromEntries((s.data?.providers ?? []).filter((p) => p.override !== null).map((p) => [p.id, p.override!])), [s.data]);
  useEffect(() => setLinks(saved), [saved]);
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (s.data?.providers ?? []).filter((p) => (!cat || p.category === cat) && (!term || `${p.name} ${p.id} ${p.category}`.toLowerCase().includes(term)));
  }, [s.data, cat, q]);
  if (s.error) return <Empty>{s.error}</Empty>;
  if (!s.data) return <Spinner />;
  const v = s.data;
  const dirty = JSON.stringify(Object.entries(links).sort()) !== JSON.stringify(Object.entries(saved).sort());
  const active = v.enabled && !v.disabled_by_env;
  const put = async (body: Record<string, unknown>, ok: string) => {
    setBusy(true);
    const r = await act(() => api.put<Overview>('/api/agency/referrals', body), ok);
    setBusy(false);
    if (r) (s.setData(r), void refreshReferrals());
    return r;
  };
  const setLink = (id: string, value: string | null) =>
    setLinks((cur) => {
      const next = { ...cur };
      if (value === null) delete next[id];
      else next[id] = value;
      return next;
    });
  const partners = v.providers.filter((p) => p.is_referral).length;
  return (
    <div className="partner-links" data-tour="partner-links">
      <div className="card pl-intro">
        <h2>
          <Icon name="link" size={18} /> Partner links
        </h2>
        <p>
          When {brand} asks for a provider key or account, it shows a <b>“Create account ↗”</b> link. If a <b>partner link</b> is configured for that provider, the link uses its partner program and displays the <span className="partner-chip">Partner link</span> label. This does not change anything for you or your customers.
        </p>
        <p className="muted small">
          HyperLevel maintainer partner links are enabled by default. The label means: “{PARTNER_HINT}” Replace any link with your own, disable links individually, or turn them all off to show the regular sign-up page. Only clicks per provider through <code>/go/…</code> are counted; no people, IP addresses, or browser data. Disable server-wide with <code>PGHL_REFERRALS_DISABLED=1</code>; configure custom links through the <code>PGHL_REFERRALS</code> environment variable (JSON). See <code>docs/referrals.md</code>.
        </p>
        <div className="pl-global" data-tour="partner-links-toggle">
          <Check checked={v.enabled} onChange={(enabled) => put({ enabled }, enabled ? 'Partner links enabled' : 'Using regular sign-up links only')} label={<b>Use partner links</b>} />
          <span className="muted small">
            {active ? `${partners} of ${v.providers.length} providers have a partner link` : 'Off — regular sign-up pages are used'} · {v.total_clicks} total clicks
          </span>
        </div>
        {v.disabled_by_env && <p className="pl-warn"><code>PGHL_REFERRALS_DISABLED=1</code> is set on the server, so regular sign-up links are shown regardless of this setting.</p>}
        {v.env_invalid && <p className="pl-warn"><code>PGHL_REFERRALS</code> is not a valid JSON object and will be ignored.</p>}
      </div>

      <div className="integ-toolbar" data-tour="partner-links-filter">
        <input type="search" placeholder="Search providers …" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search providers" />
        <div className="chips">
          <button className={`chip${cat === '' ? ' on' : ''}`} onClick={() => setCat('')}>
            All
          </button>
          {v.categories.map((c) => (
            <button key={c} className={`chip${cat === c ? ' on' : ''}`} onClick={() => setCat(cat === c ? '' : c)}>
              {c}
            </button>
          ))}
        </div>
      </div>

      {shown.length ? (
        <div className="table-wrap" data-tour="partner-links-table">
          <table className="t pl-table">
            <thead>
              <tr>
                <th>Provider</th>
                <th>Default</th>
                <th>Custom link</th>
                <th>Partner link</th>
                <th>Current destination</th>
                <th className="num">Clicks</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const own = links[r.id];
                const plain = own === '';
                // Is there a partner link this toggle switches? (own link, PGHL_REFERRALS or the maintainer default)
                const offered = !!own || (r.env_url === null ? !!r.default_url : !!r.env_url);
                return (
                  <tr key={r.id}>
                    <td data-label="Provider">
                      <b>{r.name}</b>
                      <div className="muted small">{r.category}</div>
                    </td>
                    <td data-label="Default" className="pl-default">
                      <Fallback r={r} />
                    </td>
                    <td data-label="Custom link">
                      <input
                        type="url"
                        inputMode="url"
                        value={own ?? ''}
                        onChange={(e) => setLink(r.id, e.target.value.trim() ? e.target.value : null)}
                        placeholder="https://… (blank = default)"
                        aria-label={`Custom link for ${r.name}`}
                      />
                    </td>
                    <td data-label="Partner link">
                      <Check checked={!plain} onChange={(on) => setLink(r.id, on ? null : '')} label={plain ? 'off' : offered ? 'on' : 'available'} />
                    </td>
                    <td data-label="Current destination" className="pl-target">
                      {r.url ? (
                        <>
                          {r.is_referral ? <span className="partner-chip">Partner link</span> : <Badge>{SOURCE[r.source ?? 'signup']}</Badge>}
                          {r.is_referral && <span className="muted small"> {BY[r.source!]}</span>}
                        </>
                      ) : (
                        <span className="muted small">No link</span>
                      )}
                    </td>
                    <td data-label="Klicks" className="num">
                      <b>{r.clicks}</b>
                      {r.partner_clicks > 0 && <div className="muted small">{r.partner_clicks} through partner links</div>}
                      {r.last_click_on && <div className="muted small">last {d(r.last_click_on)}</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No providers match your search.</Empty>
      )}

      <div className="row pl-actions" data-tour="partner-links-save">
        <button className="btn" disabled={!dirty || busy} onClick={() => put({ links }, 'Partner links saved')}>
          Save
        </button>
        {dirty && (
          <button className="btn secondary" onClick={() => setLinks(saved)}>
            Discard
          </button>
        )}
        <span className="grow" />
        <button className="btn ghost" disabled={!v.total_clicks || busy} onClick={async () => confirmAsk('Reset all click counters to 0?') && (await act(() => api.del<Overview>('/api/agency/referrals/clicks'), 'Counters reset').then((r) => r && s.setData(r)))}>
          Reset counters
        </button>
      </div>
    </div>
  );
}
