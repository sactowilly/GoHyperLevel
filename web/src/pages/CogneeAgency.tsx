import { useEffect, useState } from 'react';
import { api, dt } from '../api';
import { Icon } from '../icons';
import { useSession } from '../session';
import { Badge, Check, Field, Input, Modal, Select, Spinner, act, confirmAsk, toast, useLoad } from '../ui';
import { Note, PostureBadge, PurgeDialog, type Json } from './CogneeKit';
import './cognee.css';

/**
 * Agentur → Integrationen → Einrichtung → „Wissensgedächtnis (Cognee)“ (docs/cognee.md): the address and the login of the
 * self-hosted Cognee server, a test of every step, and all sub-accounts at a glance (what they share, item counts, last sync,
 * errors) with a login of their own per sub-account for stronger separation.
 */

export function CogneeAgencySetup() {
  const s = useLoad(() => api.get<Json>('/api/agency/cognee'), []);
  const [f, setF] = useState<Json | null>(null);
  const [test, setTest] = useState<Json | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const v = s.data;
    if (v && !f) setF({ base_url: v.base_url ?? '', auth_mode: v.auth_mode ?? 'password', email: v.email ?? '', secret: '', allow_private: v.configured ? !!v.allow_private : false, locations_may_enable: v.configured ? v.locations_may_enable !== false : true, allow_open_server: !!v.allow_open_server });
  }, [s.data, f]);
  if (!s.data || !f) return <Spinner />;
  const v = s.data;
  const set = (p: Json) => setF({ ...f, ...p });
  const password = f.auth_mode === 'password';
  const body = () => ({ base_url: f.base_url, auth_mode: f.auth_mode, ...(password ? { email: f.email, ...(f.secret ? { password: f.secret } : {}) } : f.secret ? { api_key: f.secret } : {}), allow_private: f.allow_private, locations_may_enable: f.locations_may_enable, allow_open_server: f.allow_open_server });
  const runTest = async () => setTest((await act(() => api.post<Json>('/api/agency/cognee/test', {}))) ?? null);
  const save = async () => {
    setBusy(true);
    const r = await act(() => api.put<Json>('/api/agency/cognee', body()), "Saved");
    setBusy(false);
    if (!r) return;
    set({ secret: '' });
    await s.reload();
    await runTest();
  };
  const hostLooksInternal = /^https?:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|[a-z0-9-]+(:\d+)?(\/|$))/i.test(f.base_url);

  return (
    <div className="card" style={{ flex: '1 1 420px' }} data-tour="cognee-agency">
      <h2>Knowledge memory (Cognee)</h2>
      <p className="muted small">
        Connect HyperLevel to a self-hosted <a href="https://github.com/topoteretes/cognee" target="_blank" rel="noopener">Cognee</a> server (knowledge graph, Apache-2.0) through its REST API. Each sub-account chooses whether and which data to share; sharing is off by default. Each sub-account gets its own datasets (<code>gh_&lt;ID&gt;_&lt;type&gt;</code>); other datasets are never read or changed. Setup, server settings, and shared data are documented in <code>docs/cognee.md</code>.
      </p>
      <Note level="info">Set <code>ENABLE_BACKEND_ACCESS_CONTROL=true</code> on the Cognee server. Give HyperLevel its own Cognee user so its datasets stay separate.</Note>
      {v.configured && v.posture?.state === 'open' && (
        <Note level="critical">
          The Cognee server responds without authentication; access control is disabled. No data is transferred until <code>ENABLE_BACKEND_ACCESS_CONTROL=true</code> is set. {v.posture.reason}
        </Note>
      )}
      <Field label="Cognee server URL" hint="For example, https://cognee.example.com or http://cognee:8000 on the same Docker network. Use plain HTTP only on a private network.">
        <Input value={f.base_url} onChange={(x) => set({ base_url: x })} placeholder="https://cognee.example.com" autoComplete="off" />
      </Field>
      <Field label="Anmeldung">
        <Select value={f.auth_mode} onChange={(x) => set({ auth_mode: x, secret: '' })} options={[['password', 'Email and password (Cognee user for HyperLevel)'], ['api_key', 'API key (Cognee → /api/v1/auth/api-keys)']]} />
      </Field>
      {password && (
        <Field label="Cognee user email">
          <Input type="email" value={f.email} onChange={(x) => set({ email: x })} placeholder="gohigh@example.com" autoComplete="off" />
        </Field>
      )}
      <Field label={password ? "Password" : 'API key'} hint="Stored encrypted and never shown again. Leave blank to keep the current value.">
        <Input type="password" value={f.secret} onChange={(x) => set({ secret: x })} autoComplete="new-password" placeholder={v.configured && v.secret_set && v.auth_mode === f.auth_mode ? `•••••••• ${v.hint}` : ''} />
      </Field>
      <Check checked={f.allow_private} onChange={(x) => set({ allow_private: x })} label={`Allow private network access (Cognee runs on the same Docker network or LAN)${hostLooksInternal && !f.allow_private ? ' — likely required' : ''}`} />
      <Check checked={f.locations_may_enable} onChange={(x) => set({ locations_may_enable: x })} label="Allow sub-account admins to enable memory (off: agency admins only)" />
      <button type="button" className="btn small ghost" onClick={() => setMore(!more)}>
        {more ? '▾' : '▸'} More settings
      </button>
      {more && <Check checked={f.allow_open_server} onChange={(x) => set({ allow_open_server: x })} label="Send data to a server without access control (not recommended; sub-accounts are not isolated there)" />}
      <div className="row" style={{ gap: 6, marginTop: 8 }}>
        <button className="btn" disabled={busy || !f.base_url || (password && !f.email) || (!v.configured && !f.secret)} onClick={save} data-tour="cognee-save">
          Save &amp; test
        </button>
        {v.configured && (
          <button className="btn secondary" onClick={runTest} data-tour="cognee-test">
            Test connection
          </button>
        )}
        {v.configured && (
          <button
            className="btn ghost"
            onClick={async () => {
              if (!confirmAsk('Remove the Cognee connection? This is allowed only when no sub-account shares data or has data stored in Cognee.')) return;
              try {
                await api.del('/api/agency/cognee');
                toast("Removed");
                setF(null);
                setTest(null);
                void s.reload();
              } catch (e) {
                if (confirmAsk(`${(e as Error).message}\n\nRemove it anyway? The data will remain on the server and can no longer be deleted through HyperLevel.`)) {
                  await act(() => api.del('/api/agency/cognee?force=1'), "Removed");
                  setF(null);
                  setTest(null);
                  void s.reload();
                }
              }
            }}
          >
            Remove
          </button>
        )}
      </div>
      {test && <TestResult r={test} />}
      {v.configured && !test && v.last_test && (
        <p className="muted small">
          Letzter Test {dt(v.last_test.at)}: {v.last_test.ok ? <Badge tone="green">ok</Badge> : <Badge tone="red">failed</Badge>} <PostureBadge state={v.posture?.state} />
        </p>
      )}
      {v.configured && <CogneeOverview />}
    </div>
  );
}

function TestResult({ r }: { r: Json }) {
  return (
    <div data-tour="cognee-test-result">
      <ul className="cg-steps">
        {r.steps.map((st: Json) => (
          <li key={st.key}>
            <Badge tone={st.ok ? (st.warn ? 'yellow' : 'green') : 'red'}>{st.ok ? (st.warn ? 'Unclear' : 'ok') : "Error"}</Badge>
            <span className="cg-step-label">{st.label}</span>
            <span className="muted small">{st.detail}</span>
          </li>
        ))}
      </ul>
      {r.ok && <Note level="ok">Connected{r.version ? ` to Cognee ${r.version}` : ''}. Sub-accounts can now enable memory in Settings → Memory.</Note>}
    </div>
  );
}

/** All sub-accounts: what is shared, counts, last sync, errors – and the agency's own switches. */
function CogneeOverview() {
  const o = useLoad(() => api.get<Json>('/api/agency/cognee/overview'), []);
  const [purge, setPurge] = useState<{ id: string; types: string[]; labels: Record<string, string> } | null>(null);
  const [account, setAccount] = useState<Json | null>(null);
  const session = useSession();
  if (!o.data) return <Spinner />;
  const rows: Json[] = o.data.locations;
  const active = rows.filter((r) => r.enabled).length;
  return (
    <div style={{ marginTop: 16 }} data-tour="cognee-overview">
      <h3 style={{ marginBottom: 4 }}>Sub-account overview</h3>
      <p className="muted small">
        {active} von {rows.length} sub-accounts share data when memory is enabled in their settings. Review status here and turn sharing off.
      </p>
      <div className="table-wrap">
        <table className="t cg-status">
          <thead>
            <tr>
              <th>Sub-account</th>
              <th>Approval</th>
              <th>Entries</th>
              <th>Last sync</th>
              <th>Access</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.name}</td>
                <td>
                  {r.enabled ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>} {r.enabled && <span className="muted small">{r.types.length} data type{r.types.length === 1 ? '' : 'en'}</span>}
                  {r.errors > 0 && (
                    <>
                      {' '}
                      <Badge tone="red">{r.errors} Error</Badge>
                    </>
                  )}
                </td>
                <td>
                  {r.items}
                  {r.pending_deletions > 0 && <span className="muted small"> · {r.pending_deletions} deletion(s) pending</span>}
                </td>
                <td>{r.last_sync_at ? dt(r.last_sync_at) : '–'}</td>
                <td>
                  <button className="btn small ghost" onClick={() => setAccount(r)}>
                    {r.account === 'override' ? <Badge tone="blue">Custom: {r.account_label}</Badge> : 'Agency account'}
                  </button>
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {r.enabled && (
                    <button
                      className="btn small secondary"
                      onClick={async () => {
                        if (!confirmAsk(`Turn off sharing for “${r.name}”? No more data will be transferred. You can then delete existing data from Cognee.`)) return;
                        const res = await act(() => api.put<Json>(`/api/agency/cognee/locations/${r.id}/settings`, { enabled: false }), 'Ausgeschaltet');
                        if (res) {
                          const labels = Object.fromEntries((res.settings.catalog as Json[]).map((c) => [c.key, c.label]));
                          if (res.offer_delete.length) setPurge({ id: r.id, types: res.offer_delete, labels });
                          void o.reload();
                        }
                      }}
                    >
                      Turn off
                    </button>
                  )}
                  {!r.enabled && r.items > 0 && (
                    <button
                      className="btn small secondary"
                      onClick={() => setPurge({ id: r.id, types: Object.keys(r.by_type).filter((t) => r.by_type[t] > 0), labels: o.data!.labels })}
                    >
                      Delete data …
                    </button>
                  )}{' '}
                  <button className="btn small ghost" onClick={() => session.switchLocation(r.id, 'settings/memory')} title="This sub-account settings → Memory">
                    <Icon name="settings" size={13} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {purge && (
        <PurgeDialog
          types={purge.types}
          labels={purge.labels}
          url={`/api/agency/cognee/locations/${purge.id}/purge`}
          onClose={() => {
            setPurge(null);
            void o.reload();
          }}
        />
      )}
      {account && (
        <AccountDialog
          row={account}
          onClose={() => {
            setAccount(null);
            void o.reload();
          }}
        />
      )}
    </div>
  );
}

/** A Cognee login of its own for one sub-account: even Cognee then keeps its data apart from the others. */
function AccountDialog({ row, onClose }: { row: Json; onClose: () => void }) {
  const [mode, setMode] = useState('password');
  const [email, setEmail] = useState('');
  const [secret, setSecret] = useState('');
  const [result, setResult] = useState<Json | null>(null);
  const own = row.account === 'override';
  return (
    <Modal
      title={`Cognee account for ${row.name}`}
      onClose={onClose}
      footer={
        <>
          {own && (
            <button
              className="btn ghost danger-text"
              onClick={async () => {
                if (await act(() => api.del(`/api/agency/cognee/locations/${row.id}/account`), 'Account removed')) onClose();
              }}
            >
              Remove custom account
            </button>
          )}
          <button
            className="btn"
            disabled={!secret || (mode === 'password' && !email)}
            onClick={async () => {
              if (await act(() => api.put(`/api/agency/cognee/locations/${row.id}/account`, mode === 'password' ? { auth_mode: 'password', email, password: secret } : { auth_mode: 'api_key', api_key: secret }), "Saved")) {
                setSecret('');
                setResult((await act(() => api.post<Json>(`/api/agency/cognee/locations/${row.id}/test`, {}))) ?? null);
              }
            }}
          >
            Save &amp; test
          </button>
        </>
      }
    >
      <p className="muted small">
        By default, all sub-accounts use the agency Cognee account. With a separate Cognee user, this sub-account datasets belong to that user and stay isolated in Cognee. You can switch accounts only before it has data in Cognee.
      </p>
      <p>
        Current: {own ? <Badge tone="blue">Custom account ({row.account_label})</Badge> : <Badge>Agency account</Badge>}
      </p>
      <Field label="Anmeldung">
        <Select value={mode} onChange={setMode} options={[['password', 'Email and password'], ['api_key', 'API key']]} />
      </Field>
      {mode === 'password' && (
        <Field label="Cognee user email">
          <Input type="email" value={email} onChange={setEmail} autoComplete="off" />
        </Field>
      )}
      <Field label={mode === 'password' ? "Password" : 'API key'}>
        <Input type="password" value={secret} onChange={setSecret} autoComplete="new-password" />
      </Field>
      {result && <TestResult r={result} />}
    </Modal>
  );
}
