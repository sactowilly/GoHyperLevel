import { useEffect, useState } from 'react';
import { api, d } from '../api';
import { ProviderIcon } from '../provider-icon';
import { Badge, Check, Copy, Field, Input, Modal, Select, Spinner, Textarea, act, confirmAsk, toast, useLoad } from '../ui';
import { PermissionPicker } from './PermissionPicker';
import { SignupLink } from '../referrals';
import { MoreFields, ProOnly } from '../areas/fields';

/**
 * Agency → Sign-in: available methods (password, passkeys, email link, Google, Microsoft,
 * GitHub, Apple, OpenID Connect), who gets an account on first login, 2FA duty for admins, session
 * lifetime and what each client's own login domain shows. Secrets are only ever sent, never shown.
 */

const MASK = '••••••';

/** Presets for common identity providers: issuer hint and the claim that carries groups. */
const PRESETS: Record<string, { label: string; issuer: string; groups: string; scopes: string; hint: string; trust?: boolean }> = {
  keycloak: { label: 'Keycloak', issuer: 'https://sso.example.com/realms/<realm>', groups: 'groups', scopes: 'openid email profile', hint: 'Set the client type to “OpenID Connect” and enable client authentication. Map groups to the “groups” token claim without the full path.' },
  authentik: { label: 'Authentik', issuer: 'https://auth.example.com/application/o/<slug>/', groups: 'groups', scopes: 'openid email profile', hint: 'Choose provider “OAuth2/OpenID” and type “Confidential”. Groups are included in the “groups” claim by default.' },
  authelia: { label: 'Authelia', issuer: 'https://auth.example.com', groups: 'groups', scopes: 'openid email profile groups', hint: 'Add a client under identity_providers.oidc.clients, allow the “groups” scope, and set require_pkce: true.' },
  zitadel: { label: 'Zitadel', issuer: 'https://<instance>.zitadel.cloud', groups: 'urn:zitadel:iam:org:project:roles', scopes: 'openid email profile urn:zitadel:iam:org:project:roles', hint: 'Create a web app with “Code” + PKCE and enable project roles in the ID token (“Assert Roles on Authentication”).' },
  okta: { label: 'Okta', issuer: 'https://<org>.okta.com/oauth2/default', groups: 'groups', scopes: 'openid email profile groups', hint: 'Create an “OIDC – Web Application” app integration and add a “groups” claim to the authorization server.' },
  azure: { label: 'Microsoft Entra ID (Azure AD)', issuer: 'https://login.microsoftonline.com/<tenant-id>/v2.0', groups: 'groups', scopes: 'openid email profile', hint: 'Register an app for your tenant only. In token configuration, add optional “email” and group ID claims. Entra does not provide email_verified, so enable “Trust email addresses”.', trust: true },
  google: { label: 'Google Workspace', issuer: 'https://accounts.google.com', groups: '', scopes: 'openid email profile', hint: 'Create an OAuth client of type “Web application” in Google Cloud. Add the allowed domains so any Google account cannot sign in.' },
  generic: { label: 'Other OIDC provider', issuer: 'https://idp.example.com', groups: 'groups', scopes: 'openid email profile', hint: 'Any provider that supports OpenID Connect Discovery (/.well-known/openid-configuration).' },
};

const emptyProvider = (preset = 'keycloak') => ({
  name: '',
  slug: '',
  preset,
  issuer: '',
  client_id: '',
  client_secret: '',
  scopes: PRESETS[preset].scopes,
  location_id: '',
  enabled: true,
  config: { claims: { email: 'email', name: 'name', groups: PRESETS[preset].groups }, trust_email: !!PRESETS[preset].trust, use_userinfo: false, jit: true, default_role: 'member', default_locations: [] as string[], default_permissions: null as string[] | null, group_rules: [] as any[], require_group: false, sync_roles: false, enforce_domains: [] as string[], allowed_domains: [] as string[], skip_2fa: true },
});

const csv = (v: string[] | undefined) => (v ?? []).join(', ');
const list = (s: string) => s.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);

function LocationPicks({ value, onChange, locations }: { value: string[]; onChange: (v: string[]) => void; locations: any[] }) {
  return (
    <div className="check-list">
      {locations.map((l) => (
        <Check key={l.id} checked={value.includes(l.id)} onChange={(on) => onChange(on ? [...value, l.id] : value.filter((x) => x !== l.id))} label={l.name} />
      ))}
    </div>
  );
}

function ProviderModal({ initial, locations, base, onClose, onSaved }: { initial: any; locations: any[]; base: string[]; onClose: () => void; onSaved: () => void }) {
  const [p, setP] = useState<any>({ ...initial, client_secret: '' });
  const [domains, setDomains] = useState({ enforce: csv(initial.config.enforce_domains), allowed: csv(initial.config.allowed_domains) });
  const c = p.config;
  const set = (patch: any) => setP({ ...p, ...patch });
  const setC = (patch: any) => setP({ ...p, config: { ...c, ...patch } });
  const preset = PRESETS[p.preset] ?? PRESETS.generic;
  const client = !!p.location_id;
  const save = async () => {
    const body = { ...p, location_id: p.location_id || null, config: { ...c, enforce_domains: list(domains.enforce), allowed_domains: list(domains.allowed) } };
    if (!body.client_secret) delete body.client_secret;
    const r = await act(() => (p.id ? api.patch(`/api/agency/sso/${p.id}`, body) : api.post('/api/agency/sso', body)), 'SSO provider saved');
    if (r) onSaved();
  };
  return (
    <Modal title={p.id ? `SSO: ${p.name}` : 'New SSO provider'} onClose={onClose} wide footer={<button className="btn" onClick={save}>Save</button>}>
      <div className="grid2">
        <Field label="Template">
          <Select
            value={p.preset}
            onChange={(v) => setP({ ...p, preset: v, scopes: PRESETS[v].scopes, config: { ...c, claims: { ...c.claims, groups: PRESETS[v].groups }, trust_email: !!PRESETS[v].trust } })}
            options={Object.entries(PRESETS).map(([k, x]) => [k, x.label])}
          />
        </Field>
        <Field label="For">
          <Select value={p.location_id} onChange={(v) => setP({ ...p, location_id: v, config: { ...c, default_role: v ? 'member' : c.default_role } })} options={[['', 'Agency (all sign-ins)'], ...locations.map((l) => [l.id, `Customer: ${l.name}`] as [string, string])]} />
        </Field>
        <Field label="Button label">
          <Input value={p.name} onChange={(v) => set({ name: v, slug: p.id ? p.slug : v.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) })} placeholder="Company sign-in" />
        </Field>
        <Field label="Short name (URL)" hint={`Redirect URI: ${base[0]}/auth/sso/${p.slug || '…'}/callback`}>
          <Input value={p.slug} onChange={(v) => set({ slug: v })} />
        </Field>
      </div>
      <p className="muted small">{preset.hint}</p>
        <Field label="Issuer or discovery URL">
        <Input value={p.issuer} onChange={(v) => set({ issuer: v })} placeholder={preset.issuer} />
      </Field>
      <div className="grid2">
        <Field label="Client ID">
          <Input value={p.client_id} onChange={(v) => set({ client_id: v })} />
        </Field>
        <Field label="Client secret" hint="Leave blank for a public client (PKCE only)">
          <Input type="password" value={p.client_secret} onChange={(v) => set({ client_secret: v })} placeholder={initial.client_secret ? '•••••• (saved)' : ''} autoComplete="off" />
        </Field>
      </div>
      <Check checked={p.enabled} onChange={(v) => set({ enabled: v })} label="Active" />
      <MoreFields id="login-sso-advanced" values={[domains.enforce, domains.allowed, c.group_rules, c.require_group, c.skip_2fa, c.sync_roles, c.use_userinfo, c.trust_email]}>
      <div className="grid2">
        <Field label="Scopes">
          <Input value={p.scopes} onChange={(v) => set({ scopes: v })} />
        </Field>
        <Field label="Claims: email · name · groups">
          <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
            <Input value={c.claims.email} onChange={(v) => setC({ claims: { ...c.claims, email: v } })} aria-label="Email claim" />
            <Input value={c.claims.name} onChange={(v) => setC({ claims: { ...c.claims, name: v } })} aria-label="Name claim" />
            <Input value={c.claims.groups} onChange={(v) => setC({ claims: { ...c.claims, groups: v } })} aria-label="Groups claim" placeholder="groups" />
          </div>
        </Field>
      </div>
      <div className="grid2">
        <Check checked={c.jit} onChange={(v) => setC({ jit: v })} label="Create accounts on first sign-in (JIT)" />
        <Check checked={c.trust_email} onChange={(v) => setC({ trust_email: v })} label="Trust email addresses (without email_verified)" />
        <Check checked={c.use_userinfo} onChange={(v) => setC({ use_userinfo: v })} label="Also query the UserInfo endpoint" />
        <Check checked={c.skip_2fa} onChange={(v) => setC({ skip_2fa: v })} label="Provider verifies MFA (no second factor here)" />
        <Check checked={c.sync_roles} onChange={(v) => setC({ sync_roles: v })} label="Sync roles and sub-accounts from groups at each sign-in" />
        <Check checked={c.require_group} onChange={(v) => setC({ require_group: v })} label="Allow members of assigned groups only" />
      </div>
      <div className="grid2" style={{ marginTop: 8 }}>
        <Field label="Require SSO for domains" hint="These addresses can sign in only through SSO (no password, email link, or passkey).">
          <Input value={domains.enforce} onChange={(v) => setDomains({ ...domains, enforce: v })} placeholder="company.com" />
        </Field>
        <Field label="Allowed domains" hint="Leave blank to allow any verified address from the provider">
          <Input value={domains.allowed} onChange={(v) => setDomains({ ...domains, allowed: v })} placeholder="example.com, example.org" />
        </Field>
      </div>
      <h3>New accounts</h3>
      <div className="grid2">
        <Field label="Role">
          <Select value={client ? 'member' : c.default_role} onChange={(v) => setC({ default_role: v })} options={client ? [['member', 'Customer sign-in']] : [['member', 'Member (permissions below)'], ['admin', 'Agency admin']]} />
        </Field>
        <div />
        {!client && (
          <Field label="Sub-accounts">
            <LocationPicks value={c.default_locations} onChange={(v) => setC({ default_locations: v })} locations={locations} />
          </Field>
        )}
        <Field label="Areas">
          <PermissionPicker value={c.default_permissions} onChange={(v) => setC({ default_permissions: v })} />
        </Field>
      </div>
      <h3>Groups → role and sub-accounts</h3>
      {c.group_rules.map((r: any, i: number) => {
        const upd = (patch: any) => setC({ group_rules: c.group_rules.map((x: any, j: number) => (j === i ? { ...x, ...patch } : x)) });
        return (
          <div key={i} className="card login-rule">
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <Field label="Group">
                <Input value={r.group} onChange={(v) => upd({ group: v })} placeholder="crm-admins" />
              </Field>
              <Field label="Role">
                <Select value={r.role ?? ''} onChange={(v) => upd({ role: v || undefined })} options={[['', '–'], ['member', 'Member'], ...(client ? [] : [['admin', 'Agency admin'] as [string, string]])]} />
              </Field>
              <button className="btn small ghost" style={{ marginBottom: 12 }} aria-label="Remove rule" onClick={() => setC({ group_rules: c.group_rules.filter((_: any, j: number) => j !== i) })}>
                ✕
              </button>
            </div>
            {!client && <LocationPicks value={r.locations ?? []} onChange={(v) => upd({ locations: v })} locations={locations} />}
          </div>
        );
      })}
      <button className="btn small secondary" onClick={() => setC({ group_rules: [...c.group_rules, { group: '', locations: [] }] })}>
        + Rule
      </button>
      </MoreFields>
    </Modal>
  );
}

export function LoginSettings() {
  const data = useLoad(() => api.get<any>('/api/agency/login'), []);
  const sso = useLoad(() => api.get<any>('/api/agency/sso'), []);
  const locs = useLoad(() => api.get<any[]>('/api/locations'), []);
  const [p, setP] = useState<any>(null);
  const [edit, setEdit] = useState<any>(null);
  const [invite, setInvite] = useState({ email: '', locations: [] as string[], send: true });
  const [domains, setDomains] = useState('');
  useEffect(() => {
    if (data.data) {
      const copy = JSON.parse(JSON.stringify(data.data));
      // Stored secrets stay on the server: an empty field and a saved hint mean “keep”.
      copy.social.github.client_secret = '';
      copy.social.apple.private_key = '';
      setP(copy);
      setDomains(csv(data.data.signup.domains));
    }
  }, [data.data]);
  if (!p || !sso.data || !locs.data) return <Spinner />;
  const locations = locs.data;
  const providers: any[] = sso.data.providers;
  const allProviders = [...(['google', 'microsoft', 'github', 'apple'] as const).filter((k) => data.data.ready[k]).map((k) => ({ id: k, label: { google: 'Google', microsoft: 'Microsoft', github: 'GitHub', apple: 'Apple' }[k] })), ...providers.filter((x) => !x.location_id).map((x) => ({ id: `oidc:${x.id}`, label: x.name }))];
  const set = (patch: any) => setP({ ...p, ...patch });
  const setSocial = (k: string, patch: any) => setP({ ...p, social: { ...p.social, [k]: { ...p.social[k], ...patch } } });
  const save = async () => {
    const body = { ...p, signup: { ...p.signup, domains: list(domains) } };
    for (const k of ['github', 'apple'])
      for (const f of ['client_secret', 'private_key'])
        if (body.social[k][f] === MASK) delete body.social[k][f];
    delete body.invites;
    const r = await act(() => api.put('/api/agency/login', body), 'Sign-in settings saved');
    if (r) data.setData(r);
  };
  const uris = (k: string) => (
    <div className="small muted">
      Redirect URI:{' '}
      {p.social[k].redirect_uris.map((u: string) => (
        <span key={u} className="login-uri">
          <code>{u}</code> <Copy text={u} />
        </span>
      ))}
    </div>
  );
  const status = (k: string) => (data.data.ready[k] ? <Badge tone="green">ready</Badge> : p.social[k].enabled ? <Badge tone="yellow">Setup incomplete</Badge> : <Badge>off</Badge>);

  return (
    <div className="login-settings">
      {data.data.break_glass && (
        <div className="card" style={{ borderColor: 'var(--red)', marginBottom: 12 }}>
          <strong>Emergency access is active:</strong> PGHL_AUTH_BREAK_GLASS=1 — admins can sign in with a password even when SSO is required. Remove this setting after recovery.
        </div>
      )}
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="card" style={{ flex: '1 1 340px' }} data-tour="login-methods">
          <h2>Sign-in methods</h2>
          <Check checked={p.password} onChange={(v) => set({ password: v })} label="Email + password" />
          <Check checked={p.passkey} onChange={(v) => set({ passkey: v })} label="Passkeys (fingerprint, face, or device PIN)" />
          <Check checked={p.magic_link} onChange={(v) => set({ magic_link: v })} label="Email link (15 minutes, single use)" />
          <hr />
          <Check checked={p.require_2fa_admins} onChange={(v) => set({ require_2fa_admins: v })} label="Require a second factor for admins (passkey or authenticator)" />
          <MoreFields id="login-methods" values={[p.link_by_email, p.mail_location_id]}>
          <Check checked={p.link_by_email} onChange={(v) => set({ link_by_email: v })} label="Link social sign-ins to existing customer accounts with the same email" />
          <div className="grid2" style={{ marginTop: 8 }}>
            <Field label="Keep sessions active (days)">
              <Input type="number" min={1} max={365} value={p.session_days} onChange={(v) => set({ session_days: Number(v) })} />
            </Field>
            <Field label="Send email links through">
              <Select value={p.mail_location_id} onChange={(v) => set({ mail_location_id: v })} options={[['', 'Automatically'], ...locations.map((l) => [l.id, l.name] as [string, string])]} />
            </Field>
          </div>
          </MoreFields>
        </div>

        <div className="card" style={{ flex: '2 1 460px' }} data-tour="login-social">
          <h2>Sign in with Google, Microsoft, GitHub, or Apple</h2>
          <div className="login-social">
            <div>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Check checked={p.social.google.enabled} onChange={(v) => setSocial('google', { enabled: v })} label={<><ProviderIcon icon="google" size={16} /> Google</>} />
                {status('google')}
              </div>
              <p className="muted small">Uses the Google app under Integrations {p.social.google.oauth_configured ? '(configured)' : '(not configured yet)'} — add the URI there as well.</p>
              {uris('google')}
            </div>
            <div>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Check checked={p.social.microsoft.enabled} onChange={(v) => setSocial('microsoft', { enabled: v })} label={<><ProviderIcon icon="microsoft" size={16} /> Microsoft</>} />
                {status('microsoft')}
              </div>
              <p className="muted small">Microsoft app under Integrations {p.social.microsoft.oauth_configured ? `(Tenant ${p.social.microsoft.tenant})` : '(not configured yet)'}. Business accounts are linked by email only when the domain is verified.</p>
              {uris('microsoft')}
            </div>
            <div>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Check checked={p.social.github.enabled} onChange={(v) => setSocial('github', { enabled: v })} label={<><ProviderIcon icon="github" size={16} /> GitHub</>} />
                <SignupLink id="github" />
                {status('github')}
              </div>
              {p.social.github.enabled && (
                <div className="grid2">
                  <Field label="Client ID">
                    <Input value={p.social.github.client_id} onChange={(v) => setSocial('github', { client_id: v })} />
                  </Field>
                  <Field label="Client secret">
                    <Input type="password" value={p.social.github.client_secret} onChange={(v) => setSocial('github', { client_secret: v })} autoComplete="off" placeholder={data.data.social.github.client_secret ? '•••••• (saved)' : ''} />
                  </Field>
                </div>
              )}
              {uris('github')}
            </div>
            <div>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Check checked={p.social.apple.enabled} onChange={(v) => setSocial('apple', { enabled: v })} label={<><ProviderIcon icon="apple" size={16} /> Apple</>} />
                {status('apple')}
              </div>
              {p.social.apple.enabled && (
                <>
                  <div className="grid2">
                    <Field label="Services-ID">
                      <Input value={p.social.apple.client_id} onChange={(v) => setSocial('apple', { client_id: v })} placeholder="com.firma.login" />
                    </Field>
                    <Field label="Team-ID">
                      <Input value={p.social.apple.team_id} onChange={(v) => setSocial('apple', { team_id: v })} />
                    </Field>
                    <Field label="Key-ID">
                      <Input value={p.social.apple.key_id} onChange={(v) => setSocial('apple', { key_id: v })} />
                    </Field>
                  </div>
                  <Field label="Key (.p8 file)">
                    <Textarea value={p.social.apple.private_key} onChange={(v) => setSocial('apple', { private_key: v })} rows={3} placeholder={data.data.social.apple.private_key ? '•••••• saved – paste a new key to replace it' : '-----BEGIN PRIVATE KEY-----'} /> {/* oss-check: allow */}
                  </Field>
                </>
              )}
              {uris('apple')}
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 12 }} data-tour="login-oidc">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>Single Sign-on (OpenID Connect)</h2>
          <button className="btn" onClick={() => setEdit(emptyProvider())}>
            + SSO provider
          </button>
        </div>
        <p className="muted small">
          Keycloak, Authentik, Authelia, Zitadel, Okta, Entra ID, Google Workspace … – also per customer for their own sign-in domain.
          <ProOnly> Connect SAML providers through an OIDC broker (for example, Keycloak or Authentik).</ProOnly>
        </p>
        {providers.length > 0 && (
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr>
                  <th>Provider</th>
                  <th>For</th>
                  <th>SSO required</th>
                  <th>Logins</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {providers.map((x) => (
                  <tr key={x.id}>
                    <td>
                      <strong>{x.name}</strong> {x.enabled ? <Badge tone="green">active</Badge> : <Badge>off</Badge>}
                      <div className="muted small">{x.issuer}</div>
                    </td>
                    <td>{x.location_id ? locations.find((l) => l.id === x.location_id)?.name ?? "Customer" : "Agency"}</td>
                    <td className="small">{x.config.enforce_domains.length ? x.config.enforce_domains.map((dm: string) => `@${dm}`).join(', ') : '–'}</td>
                    <td>{x.users}</td>
                    <td className="actions">
                      <button
                        className="btn small secondary"
                        onClick={async () => {
                          const r = await act(() => api.post(`/api/agency/sso/${x.id}/test`));
                          if (r) r.ok ? toast(`Connection OK: ${r.keys} keys${r.pkce === false ? ' (without PKCE details)' : ''}`) : toast(`Error: ${r.error}`);
                        }}
                      >
                        Test
                      </button>
                      <button className="btn small secondary" onClick={() => setEdit(JSON.parse(JSON.stringify(x)))}>
                        Edit
                      </button>
                      <button className="btn small ghost" onClick={async () => confirmAsk(`„${x.name}“ delete? Linked users will sign in differently afterward.`) && (await act(() => api.del(`/api/agency/sso/${x.id}`), "Deleted")) && sso.reload()}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="row" style={{ alignItems: 'flex-start', marginTop: 12 }}>
        <div className="card" style={{ flex: '1 1 380px' }} data-tour="login-signup">
          <h2>New accounts on first sign-in</h2>
          <p className="muted small">Applies to Google and other social sign-ins, and email links. SSO providers have their own setting (JIT).</p>
          <Field label="Registration">
            <Select value={p.signup.mode} onChange={(v) => set({ signup: { ...p.signup, mode: v } })} options={[['closed', 'Closed — existing accounts only'], ['invite', 'Invitation only'], ['domains', 'Allowed email domains']]} />
          </Field>
          {p.signup.mode === 'domains' && (
            <Field label="Domains" hint="Verified addresses on these domains can create a customer account.">
              <Input value={domains} onChange={setDomains} placeholder="example.com" />
            </Field>
          )}
          {p.signup.mode !== 'closed' && (
            <>
              <Field label="Sub-accounts for new accounts">
                <LocationPicks value={p.signup.locations} onChange={(v) => set({ signup: { ...p.signup, locations: v } })} locations={locations} />
              </Field>
              <Field label="Areas">
                <PermissionPicker value={p.signup.permissions} onChange={(v) => set({ signup: { ...p.signup, permissions: v } })} />
              </Field>
            </>
          )}
          {p.signup.mode === 'invite' && (
            <>
              <h3>Invitations</h3>
              {data.data.invites.map((i: any) => (
                <div key={i.email} className="signin-row">
                  <span style={{ flex: 1 }}>
                    {i.email} <span className="muted small">to {d(i.expires_at)}</span>
                  </span>
                  <button className="btn small ghost" onClick={async () => (await act(() => api.del(`/api/agency/login/invites/${encodeURIComponent(i.email)}`), "Removed")) && data.reload()}>
                    Remove
                  </button>
                </div>
              ))}
              <div className="row" style={{ alignItems: 'flex-end' }}>
                <Field label="Email">
                  <Input type="email" value={invite.email} onChange={(v) => setInvite({ ...invite, email: v })} />
                </Field>
                <Check checked={invite.send} onChange={(v) => setInvite({ ...invite, send: v })} label="Send link by email" />
                <button
                  className="btn secondary"
                  style={{ marginBottom: 12 }}
                  onClick={async () => {
                    const r = await act(() => api.post('/api/agency/login/invites', { ...invite, locations: invite.locations.length ? invite.locations : p.signup.locations, permissions: p.signup.permissions }), "Invited");
                    if (r) (setInvite({ ...invite, email: '' }), data.reload());
                  }}
                >
                  Invite
                </button>
              </div>
            </>
          )}
        </div>

        <div className="card" style={{ flex: '1 1 420px' }} data-tour="login-clients">
          <h2>Customer sign-ins</h2>
          <p className="muted small">What the sign-in page displays on customer domains (Agency → Customers → Branding). Customer-specific SSO providers are always shown.</p>
          {locations.map((l) => {
            const cfg = p.clients[l.id];
            const upd = (patch: any) => setP({ ...p, clients: { ...p.clients, [l.id]: { password: true, magic_link: true, passkey: true, providers: null, ...cfg, ...patch } } });
            return (
              <details key={l.id} className="login-client">
                <summary>
                  <strong>{l.name}</strong> {cfg ? <Badge tone="blue">Custom settings</Badge> : <span className="muted small">Use agency settings</span>}
                </summary>
                <div className="grid2">
                  <Check checked={cfg?.password ?? true} onChange={(v) => upd({ password: v })} label="Password" />
                  <Check checked={cfg?.passkey ?? true} onChange={(v) => upd({ passkey: v })} label="Passkey" />
                  <Check checked={cfg?.magic_link ?? true} onChange={(v) => upd({ magic_link: v })} label="Email-Link" />
                  <Check checked={!cfg?.providers} onChange={(v) => upd({ providers: v ? null : [] })} label="Use all providers enabled for the agency" />
                </div>
                {cfg?.providers && (
                  <div className="check-list">
                    {allProviders.map((x) => (
                      <Check key={x.id} checked={cfg.providers.includes(x.id)} onChange={(on) => upd({ providers: on ? [...cfg.providers, x.id] : cfg.providers.filter((y: string) => y !== x.id) })} label={x.label} />
                    ))}
                  </div>
                )}
                {cfg && (
                  <button className="btn small ghost" onClick={() => setP({ ...p, clients: { ...p.clients, [l.id]: null } })}>
                    Reset
                  </button>
                )}
              </details>
            );
          })}
        </div>
      </div>

      <p style={{ marginTop: 12 }}>
        <button className="btn" onClick={save} data-tour="login-save">
          Save
        </button>
      </p>

      {edit && (
        <ProviderModal
          initial={edit}
          locations={locations}
          base={sso.data.callback_base}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            sso.reload();
          }}
        />
      )}
    </div>
  );
}
