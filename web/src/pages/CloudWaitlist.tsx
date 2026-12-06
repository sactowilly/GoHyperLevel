import { useState } from 'react';
import { api, dt } from '../api';
import { act, Badge, Empty, Input, Spinner, Stat, useLoad } from '../ui';
import { SortableGrid } from '../sortable/Sortable';

/**
 * Agentur → Cloud → Warteliste: whether the waitlist mode is on (and why), where the sign-ups go (the HQ form with Double-Opt-in, or the
 * built-in list), the built-in list with search, CSV export and deletion. Server side: modules/cloud-waitlist.ts,
 * docs/cloud.md#waitlist-mode.
 */

interface Item {
  id: string;
  email: string;
  name: string;
  plan: string;
  lang: string;
  source: string;
  consent_text: string;
  consent_at: string;
  created_at: string;
  updated_at: string;
}
interface Data {
  enabled: boolean;
  reason: 'env' | 'no_billing' | null;
  cloud: boolean;
  via: 'forms' | 'builtin';
  forms: { location_id: string; location_name: string; form_id: string; doi: boolean } | null;
  privacy_url: string;
  total: number;
  by_plan: Record<string, number>;
  items: Item[];
}

const PLAN: Record<string, string> = { solo: 'Cloud Solo', team: 'Cloud Team & Company', agency: 'Cloud Agentur' };
const REASON: Record<string, string> = {
  env: 'PGHL_CLOUD_WAITLIST=1 is set.',
  no_billing: 'Stripe is not configured, so the cloud stays on the waitlist until billing is set up.',
};

export function CloudWaitlist() {
  const [q, setQ] = useState('');
  const d = useLoad(() => api.get<Data>(`/api/cloud/waitlist${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`), [q]);
  const x = d.data;
  if (!x) return <Spinner />;
  const remove = async (it: Item) => {
    if (!window.confirm(`Remove ${it.email} from the waitlist? This cannot be undone.`)) return;
    if (await act(() => api.del(`/api/cloud/waitlist/${it.id}`), "Deleted")) d.reload();
  };
  return (
    <>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>
          Waitlist {x.enabled ? <Badge tone="green">active</Badge> : <Badge tone="gray">off</Badge>}
        </h3>
        {x.enabled ? (
          <p style={{ margin: 0 }}>
            New sign-ups, payments, and trials are disabled. Pricing and the home page show planned plans and the waitlist form. Existing customers can keep working as usual.{' '}
            <span className="muted">{x.reason ? REASON[x.reason] : ''}</span>
          </p>
        ) : (
          <p style={{ margin: 0 }}>The cloud is open: customers can sign up at /start. The form is not accepting entries, and the list below is retained.</p>
        )}
        <p className="muted small" style={{ marginBottom: 0 }}>
          {x.forms
            ? `Entries go to form ${x.forms.form_id} in sub-account “${x.forms.location_name || x.forms.location_id}” (PGHL_LANDING_LOCATION)${x.forms.doi ? ' with double opt-in' : ''}, where they are stored as contacts with consent records. This list shows only entries previously collected here.`
            : 'Entries are stored in the built-in list below: email, optional name and plan, language, consent text and timestamp, and a hashed IP only. The list never sends email.'}
          {x.privacy_url ? ` Privacy link on the form: ${x.privacy_url}` : ' No privacy link is set (PGHL_LANDING_PRIVACY_URL).'}
        </p>
      </div>
      <SortableGrid id="cloud-waitlist.stats" className="stats" style={{ margin: '12px 0' }}>
        <Stat label="Entries" value={x.total} />
        {Object.entries(PLAN).map(([k, n]) => (
          <Stat key={k} label={n} value={x.by_plan[k] ?? 0} />
        ))}
        <Stat label="Undecided" value={x.by_plan.none ?? 0} />
      </SortableGrid>
      <div className="card">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
          <div style={{ flex: '1 1 240px' }}>
          <Input value={q} onChange={setQ} placeholder="Search by email or name" aria-label="Search waitlist" />
          </div>
          <a className="btn small secondary" href="/api/cloud/waitlist.csv" download>
            Export CSV
          </a>
        </div>
        {x.items.length ? (
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr>
                  <th>Booked</th>
                  <th>Email</th>
                  <th>Plan</th>
                  <th>Language</th>
                  <th>Consent</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {x.items.map((it) => (
                  <tr key={it.id}>
                    <td className="nowrap">{dt(it.created_at)}</td>
                    <td>
                      {it.email}
                      {it.name && <div className="muted small">{it.name}</div>}
                    </td>
                    <td>{PLAN[it.plan] ?? '–'}</td>
                    <td>{it.lang === 'en' ? "English" : "German"}</td>
                    <td className="nowrap" title={it.consent_text}>
                      {dt(it.consent_at)}
                    </td>
                    <td>
                      <button className="btn small secondary" onClick={() => remove(it)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>{q ? "Nothing found." : 'No one is on the waitlist yet.'}</Empty>
        )}
        <p className="muted small" style={{ marginBottom: 0 }}>
          Data access and deletion (GDPR): delete entries individually; exports and deletions are recorded in the audit log. The built-in list collects entries without double opt-in and never sends email. Send one launch message yourself, without additional marketing.
        </p>
      </div>
    </>
  );
}
