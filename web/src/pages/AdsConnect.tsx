import { useEffect, useState } from 'react';
import { api, money } from '../api';
import { Badge, Check, CodeBox, Field, Input, Link, Select, Spinner, act, confirmAsk, toast, toastError, useLoad } from '../ui';
import { useSession } from '../session';
import { fromCents, toCents } from './AdsKit';

/** Connect Meta and Google Ads, choose ad accounts, set a daily budget limit, and configure the agency apps. */

export function AdsConnections() {
  const { data, loading, reload } = useLoad(() => api.get<any>('/api/ads/connections'), []);
  const session = useSession();

  // The OAuth round trip comes back here with ?oauth=ok|error.
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const r = p.get('oauth');
    if (!r) return;
    if (r === 'ok') toast(`${p.get('platform') === 'google' ? 'Google Ads' : 'Meta'} connected — choose an account`);
    else toastError(new Error(p.get('msg') || 'Connection failed'));
    history.replaceState(null, '', location.pathname);
    void reload();
  }, []);

  if (loading && !data) return <Spinner />;
  if (!data) return <p>You do not have access to these connections.</p>;
  return (
    <>
      <MetaCard c={data.meta} reload={reload} />
      <GoogleCard c={data.google} reload={reload} />
      <LimitCard cents={data.settings.max_daily_budget_cents} reload={reload} />
      {session.user.role === 'admin' && <AgencyCard />}
      <p className="muted small">
        You can also enter a token manually (Meta system user or Google refresh token): <Link to="attribution/settings">Attribution → Tracking & Ad Accounts</Link>. This connection is also used for ad reports.
      </p>
    </>
  );
}

const expires = (iso: string | null) => {
  if (!iso) return null;
  const days = Math.round((Date.parse(iso) - Date.now()) / 864e5);
  return days < 0 ? 'Expired' : days <= 14 ? `Expires in ${days} days (renewed automatically)` : `Valid until ${new Date(iso).toLocaleDateString('en-US')}`;
};

function StatusLine({ c }: { c: any }) {
  return c.connected ? <Badge tone={c.last_error ? 'red' : 'green'}>{c.last_error ? 'Error' : 'Connected'}</Badge> : c.needs_selection ? <Badge tone="yellow">Choose account</Badge> : <Badge>Not connected</Badge>;
}

function MetaCard({ c, reload }: { c: any; reload: () => void }) {
  const [leadAds, setLeadAds] = useState(true);
  const [busy, setBusy] = useState(false);
  const [choose, setChoose] = useState(c.needs_selection || (c.connected && !c.page));
  const start = async () => {
    setBusy(true);
    const r = await act(() => api.post('/api/ads/connect/meta/start', { lead_ads: leadAds }));
    if (r?.url) location.href = r.url;
    else setBusy(false);
  };
  return (
    <div className="card" data-tour="ads-connect-meta">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>Meta Ads (Facebook & Instagram)</h2>
        <StatusLine c={c} />
      </div>
      {c.has_token ? (
        <>
          <p className="small">
            {c.account ? (
              <>
                Ad account: <strong>{c.account.name || c.account.id}</strong> ({c.account.currency}) · Page: <strong>{c.page?.name ?? 'none selected'}</strong>
                {c.pixel_id ? ` · Pixel ${c.pixel_id}` : ''}
              </>
            ) : (
              'No ad account selected yet.'
            )}
            <span className="muted">
              {' '}
              · {c.via === 'oauth' ? `Signed in as ${c.account_email || 'Meta account'}` : 'Manual token'}
              {expires(c.token_expires_at) ? ` · ${expires(c.token_expires_at)}` : ''}
            </span>
          </p>
          {c.last_error && <p style={{ color: 'var(--red)' }}>{c.last_error}</p>}
          {c.connected && !c.can_manage && <p style={{ color: 'var(--yellow)' }}>This connection is read-only. Reconnect and grant “Manage ads” (ads_management) permission to create campaigns.</p>}
          {c.connected && c.via === 'oauth' && !c.lead_ads && <p className="muted small">To use lead ads, reconnect and select “Lead forms.”</p>}
          {choose && <MetaSelect c={c} onDone={() => (setChoose(false), reload())} />}
        </>
      ) : (
        <p className="muted">
          Sign in with Facebook. HyperLevel creates paused campaigns in your ad account and reads performance data. HyperLevel never sees your password.
          {!c.agency.ready && <strong> The agency must configure the Meta app first (under “Agency” below).</strong>}
        </p>
      )}
      <Check checked={leadAds} onChange={setLeadAds} label="Also enable lead ads: create instant forms and import leads as contacts" />
      <div className="actions" style={{ marginTop: 10 }}>
        <button className="btn" disabled={busy || !c.agency.ready} onClick={start}>
          {c.has_token ? "Reconnect" : 'Connect Meta'}
        </button>
        {c.has_token && !choose && (
          <button className="btn secondary" onClick={() => setChoose(true)}>
            Choose account, page, and pixel
          </button>
        )}
        {c.has_token && (
          <button className="btn ghost" onClick={async () => confirmAsk('Disconnect Meta? Saved ad data from Meta will be deleted.') && (await act(() => api.del('/api/ads/connections/meta'), "Disconnected"), reload())}>
            Disconnect
          </button>
        )}
      </div>
    </div>
  );
}

function MetaSelect({ c, onDone }: { c: any; onDone: () => void }) {
  const [acc, setAcc] = useState<string>(c.account?.id ?? '');
  const opts = useLoad(() => api.get<any>(`/api/ads/connections/meta/options${acc ? `?ad_account_id=${acc}` : ''}`), [acc]);
  const [page, setPage] = useState<string>(c.page?.id ?? '');
  const [pixel, setPixel] = useState<string>(c.pixel_id ?? '');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // One choice is taken for the person.
    if (!acc && opts.data?.ad_accounts?.length === 1) setAcc(opts.data.ad_accounts[0].id);
  }, [opts.data]);
  const save = async () => {
    setBusy(true);
    const r = await act(() => api.put('/api/ads/connections/meta/selection', { ad_account_id: acc || undefined, page_id: page, pixel_id: pixel }), "Saved");
    setBusy(false);
    if (r) onDone();
  };
  if (opts.loading && !opts.data) return <Spinner />;
  if (opts.error) return <p style={{ color: 'var(--red)' }}>{opts.error}</p>;
  const d = opts.data;
  return (
    <div className="ads-select">
      <div className="grid3">
        <Field label="Ad account">
          <Select value={acc} onChange={(v) => (setAcc(v), setPixel(''))} placeholder="– choose –" options={(d?.ad_accounts ?? []).map((a: any) => [a.id, `${a.name || a.id} (${a.currency}${a.status !== 'active' ? `, ${a.status}` : ''})`] as [string, string])} />
        </Field>
        <Field label="Facebook page" hint="Ads appear under this page's name; required for lead ads">
          <Select value={page} onChange={setPage} placeholder="– none –" options={(d?.pages ?? []).map((p: any) => [p.id, p.name] as [string, string])} />
        </Field>
        <Field label="Pixel (optional)" hint="For website leads and conversions">
          <Select value={pixel} onChange={setPixel} placeholder="– none –" options={(d?.pixels ?? []).map((p: any) => [p.id, `${p.name} (${p.id})`] as [string, string])} />
        </Field>
      </div>
      <button className="btn" disabled={busy || !acc} onClick={save}>
        Save selection
      </button>
    </div>
  );
}

function GoogleCard({ c, reload }: { c: any; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [choose, setChoose] = useState(c.needs_selection);
  const start = async () => {
    setBusy(true);
    const r = await act(() => api.post('/api/ads/connect/google/start', {}));
    if (r?.url) location.href = r.url;
    else setBusy(false);
  };
  return (
    <div className="card" data-tour="ads-connect-google">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>Google Ads</h2>
        <StatusLine c={c} />
      </div>
      {c.has_token ? (
        <>
          <p className="small">
            {c.account ? (
              <>
                Account: <strong>{c.account.name || c.account.id}</strong> ({c.account.id}, {c.account.currency}){c.test_account ? ' · Test account' : ''}
                {c.login_customer_id ? ` · through manager account ${c.login_customer_id}` : ''}
              </>
            ) : (
              'No account selected yet.'
            )}
            <span className="muted"> · {c.via === 'oauth' ? `Signed in as ${c.account_email}` : 'Manual credentials'}</span>
          </p>
          {c.last_error && <p style={{ color: 'var(--red)' }}>{c.last_error}</p>}
          {choose && <GoogleSelect c={c} onDone={() => (setChoose(false), reload())} />}
        </>
      ) : (
        <p className="muted">
          Sign in with a Google account that can access the Google Ads account. HyperLevel uses the Google app and the agency's developer token.
          {!c.agency.ready && (
            <strong>
              {' '}
              Still needed: {!c.agency.oauth_app && 'the Google app (Agency → Integrations)'}
              {!c.agency.oauth_app && !c.agency.developer_token && ' und '}
              {!c.agency.developer_token && 'the developer token (under “Agency” below)'}.
            </strong>
          )}
        </p>
      )}
      <div className="actions" style={{ marginTop: 10 }}>
        <button className="btn" disabled={busy || !c.agency.ready} onClick={start}>
          {c.has_token ? "Reconnect" : "Connect with Google"}
        </button>
        {c.has_token && !choose && (
          <button className="btn secondary" onClick={() => setChoose(true)}>
            Choose account
          </button>
        )}
        {c.has_token && (
          <button className="btn ghost" onClick={async () => confirmAsk('Disconnect Google Ads? Access will be revoked and saved Google ad data will be deleted.') && (await act(() => api.del('/api/ads/connections/google'), "Disconnected"), reload())}>
            Disconnect
          </button>
        )}
      </div>
    </div>
  );
}

function GoogleSelect({ c, onDone }: { c: any; onDone: () => void }) {
  const opts = useLoad(() => api.get<any>('/api/ads/connections/google/options'), []);
  const [cid, setCid] = useState<string>(c.account?.id ?? '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const r = await act(() => api.put('/api/ads/connections/google/selection', { customer_id: cid }), "Saved");
    setBusy(false);
    if (r) onDone();
  };
  if (opts.loading && !opts.data) return <Spinner />;
  if (opts.error) return <p style={{ color: 'var(--red)' }}>{opts.error}</p>;
  const list = opts.data?.customers ?? [];
  return (
    <div className="ads-select">
      <Field label="Google Ads account" hint={list.length ? undefined : 'This login cannot access an ad account, or the developer token only allows access to test accounts.'}>
        <Select value={cid} onChange={setCid} placeholder="– choose –" options={list.map((x: any) => [x.id, `${x.name} (${x.id}, ${x.currency})${x.test ? ' – Testkonto' : ''}${x.via_mcc ? ' – Verwaltungskonto' : ''}`] as [string, string])} />
      </Field>
      <button className="btn" disabled={busy || !cid} onClick={save}>
        Save selection
      </button>
    </div>
  );
}

function LimitCard({ cents, reload }: { cents: number; reload: () => void }) {
  const [v, setV] = useState(fromCents(cents));
  return (
    <div className="card" data-tour="ads-limit">
      <h2>Daily budget limit</h2>
      <p className="muted small">Budgets for new campaigns and budget changes, including changes by the AI agent, cannot exceed this limit. This helps prevent mistakes.</p>
      <div className="row" style={{ alignItems: 'flex-end', gap: 10 }}>
        <div style={{ width: 180 }}>
          <Field label="Maximum daily budget (€)" hint={`Current: ${money(cents)}`}>
            <Input inputMode="decimal" value={v} onChange={setV} />
          </Field>
        </div>
        <button className="btn secondary" style={{ marginBottom: 20 }} disabled={!toCents(v) || toCents(v) === cents} onClick={async () => (await act(() => api.put('/api/ads/settings', { max_daily_budget_cents: toCents(v) }), "Saved"), reload())}>
          Save
        </button>
      </div>
    </div>
  );
}

function AgencyCard() {
  const { data, reload } = useLoad(() => api.get<any>('/api/ads/agency').catch(() => null), []);
  const [f, setF] = useState<Record<string, string>>({});
  if (!data) return null;
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  const save = async () => {
    const meta: Record<string, string> = {};
    const google: Record<string, string> = {};
    for (const k of ['app_id', 'app_secret']) if (f[`meta.${k}`] !== undefined) meta[k] = f[`meta.${k}`];
    for (const k of ['developer_token', 'login_customer_id']) if (f[`google.${k}`] !== undefined) google[k] = f[`google.${k}`];
    const r = await act(() => api.put('/api/ads/agency', { meta, google }), "Saved");
    if (r) (setF({}), reload());
  };
  return (
    <div className="card" data-tour="ads-agency">
      <h2>Agency access for all sub-accounts</h2>
      <p className="muted small">Configure this once; each sub-account can then connect by signing in. Secrets are encrypted at rest and never displayed.</p>
      <h3>Meta-App</h3>
      <div className="grid2">
        <Field label="App ID" hint="developers.facebook.com → Your app → Settings → Basic">
          <Input value={f['meta.app_id'] ?? data.meta.app_id} onChange={(v) => set('meta.app_id', v)} />
        </Field>
        <Field label="App-Secret">
          <Input type="password" autoComplete="off" value={f['meta.app_secret'] ?? ''} onChange={(v) => set('meta.app_secret', v)} placeholder={data.meta.secret_set ? '•••••• gespeichert' : ''} />
        </Field>
      </div>
      <p className="small muted">Valid OAuth redirect URI (Facebook Login → Settings):</p>
      {data.meta.redirect_uris.map((u: string) => (
        <CodeBox key={u} text={u} />
      ))}
      <p className="small muted" style={{ marginTop: 8 }}>
        Lead ads webhook (App → Webhooks → Page → <code>leadgen</code>): callback URL and verification token
      </p>
      <CodeBox text={data.meta.webhook_url} />
      <CodeBox text={data.meta.verify_token} />
      <h3>Google Ads</h3>
      <div className="grid2">
        <Field label="Developer-Token" hint="Google Ads (Verwaltungskonto) → Tools → API-Center">
          <Input type="password" autoComplete="off" value={f['google.developer_token'] ?? ''} onChange={(v) => set('google.developer_token', v)} placeholder={data.google.developer_token_set ? '•••••• gespeichert' : ''} />
        </Field>
        <Field label="Manager account ID (MCC, optional)" hint="Only if customer accounts are under a manager account">
          <Input value={f['google.login_customer_id'] ?? data.google.login_customer_id} onChange={(v) => set('google.login_customer_id', v)} placeholder="123-456-7890" />
        </Field>
      </div>
      <p className="small muted">
        {data.google.oauth_app ? <Badge tone="green">Google app configured</Badge> : <Badge tone="yellow">Google app missing</Badge>} Add the Google app (OAuth client) under <Link to="agency/integrations">Agency → Integrations</Link>. Add this redirect URI there and enable the “Google Ads API” scope:
      </p>
      {data.google.redirect_uris.map((u: string) => (
        <CodeBox key={u} text={u} />
      ))}
      <div className="actions" style={{ marginTop: 12 }}>
        <button className="btn" onClick={save} disabled={!Object.keys(f).length}>
          Save
        </button>
        <button className="btn ghost" onClick={async () => confirmAsk('Generate a new verification token? You must also update it in Meta.') && (await act(() => api.put('/api/ads/agency', { meta: { regenerate_verify_token: true } }), 'New token generated'), reload())}>
          Regenerate verification token
        </button>
      </div>
    </div>
  );
}
