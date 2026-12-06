import { useState } from 'react';
import { api } from '../api';
import { Icon } from '../icons';
import { useSession } from '../session';
import { Badge, Check, Empty, Field, Input, Modal, Spinner, act, toast, useLoad } from '../ui';
import { MeterBar, type CloudMe } from './CloudKit';

/** Cloud-Konto: the team (members of the account) and – for Agentur – client accounts, white-label and login domains. */

interface Member {
  id: string;
  email: string;
  name: string;
  role: 'owner' | 'member';
  all_locations: boolean;
  locations: string[];
  hr: boolean;
  invited: boolean;
  created_at: string;
}

function InviteModal({ me, locations, onClose, onDone }: { me: CloudMe; locations: { id: string; name: string; primary: boolean }[]; onClose: () => void; onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [hr, setHr] = useState(false);
  const [only, setOnly] = useState<string[]>([]);
  const agency = me.tenant.entitlements.client_accounts;
  const save = async () => {
    const r = await act(() => api.post<{ mail: string; link: string }>('/api/cloud/team', { email, name, hr, ...(only.length ? { locations: only } : {}) }));
    if (r) {
      toast(r.mail === 'sent' ? 'Invitation sent' : 'User created — copy the invitation link');
      onDone();
      onClose();
    }
  };
  return (
    <Modal
      title="Invite user"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={!email.includes('@')} onClick={save}>
            Send invitation
          </button>
        </>
      }
    >
      <Field label="Email">
        <Input type="email" value={email} onChange={setEmail} autoFocus />
      </Field>
      <Field label="Name (optional)">
        <Input value={name} onChange={setName} />
      </Field>
      <Check checked={hr} onChange={setHr} label="Can view HR information (salaries, absences)" />
      {agency && (
        <Field label="Access to" hint="Leave blank for all sub-accounts. A login limited to one customer gets the standard customer sections.">
          <div className="cloud-locs">
            {locations.map((l) => (
              <Check key={l.id} checked={only.includes(l.id)} onChange={(v) => setOnly(v ? [...only, l.id] : only.filter((x) => x !== l.id))} label={l.name + (l.primary ? ' (Primary account)' : '')} />
            ))}
          </div>
        </Field>
      )}
    </Modal>
  );
}

export function CloudTeam({ me, owner, reload }: { me: CloudMe; owner: boolean; reload: () => void }) {
  const team = useLoad(() => api.get<{ members: Member[]; limit: number | null; locations: { id: string; name: string; primary: boolean }[] }>('/api/cloud/team'), []);
  const [invite, setInvite] = useState(false);
  const x = team.data;
  if (!x) return <Spinner />;
  const full = x.limit !== null && x.members.length >= x.limit;
  return (
    <div className="card" data-tour="cloud-team">
      <div className="saas-subtabs">
        <div>
          <h3 style={{ marginTop: 0 }}>Team</h3>
          <p className="muted small" style={{ marginTop: 0 }}>
            {x.limit === null ? 'Unlimited users — no per-seat fee.' : `Your plan includes ${x.limit} users. Upgrade to Cloud Team & Company for more users, with no per-user fee.`}
          </p>
        </div>
        {owner && (
          <button className="btn" disabled={full || me.tenant.read_only} onClick={() => setInvite(true)} data-tour="cloud-invite">
            <Icon name="plus" /> Invite user
          </button>
        )}
      </div>
      <div className="table-wrap">
<table className="t">
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Role</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {x.members.map((m) => (
            <tr key={m.id}>
              <td>{m.name}</td>
              <td>{m.email}</td>
              <td>
                {m.role === 'owner' ? <Badge tone="blue">Owner</Badge> : <Badge>Member</Badge>} {m.invited && <Badge tone="yellow">Invited</Badge>} {m.hr && m.role !== 'owner' && <Badge tone="purple">HR</Badge>}
                {!m.all_locations && <span className="muted small"> · {m.locations.length} sub-account(s)</span>}
              </td>
              <td className="nowrap" style={{ textAlign: 'right' }}>
                {owner && m.role !== 'owner' && m.invited && (
                  <button
                    className="btn small secondary"
                    onClick={async () => {
                      const r = await act(() => api.post<{ mail: string }>(`/api/cloud/team/${m.id}/invite`, {}));
                      if (r) toast(r.mail === 'sent' ? 'Invitation sent again' : 'Link created');
                    }}
                  >
                    Resend invitation
                  </button>
                )}{' '}
                {owner && m.role !== 'owner' && (
                  <button
                    className="btn small ghost"
                    onClick={async () => {
                      if (!window.confirm(`Remove ${m.name || m.email}? This will delete their login.`)) return;
                      if (await act(() => api.del(`/api/cloud/team/${m.id}`), "Removed")) {
                        void team.reload();
                        reload();
                      }
                    }}
                  >
                    Remove
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
</div>
      {invite && <InviteModal me={me} locations={x.locations} onClose={() => setInvite(false)} onDone={() => (void team.reload(), reload())} />}
    </div>
  );
}

// --- Agentur: clients and white-label --------------------------------------------------------------------

interface Client {
  id: string;
  name: string;
  primary: boolean;
  contacts: number;
  users: number;
  meters: Record<'emails' | 'sms' | 'ai' | 'storage_mb', { used: number; limit: number | null; overage: string }>;
  domain: string;
  domain_status?: { status: string };
}

const BRAND_FIELDS: [string, string, string][] = [
  ['name', 'Application name', 'e.g., Pixel CRM'],
  ['logo_url', 'Logo URL (https://…)', ''],
  ['color', 'Accent color (#rrggbb)', '#2563eb'],
  ['login_title', 'Sign-in page heading', ''],
  ['login_text', 'Sign-in page text', ''],
  ['support_email', "Support email", ''],
];

function NewClient({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState('');
  return (
    <Modal
      title="New customer account"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn"
            disabled={!name.trim()}
            onClick={async () => {
              if (await act(() => api.post('/api/cloud/clients', { name }), 'Customer account created')) {
                onDone();
                onClose();
              }
            }}
          >
            Create
          </button>
        </>
      }
    >
      <Field label="Customer name" hint="Each customer gets a separate account with their own pipeline and templates at no extra cost.">
        <Input value={name} onChange={setName} autoFocus />
      </Field>
    </Modal>
  );
}

function DeleteClient({ c, onClose, onDone }: { c: Client; onClose: () => void; onDone: () => void }) {
  const [confirm, setConfirm] = useState('');
  return (
    <Modal
      title="Delete customer account"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn danger"
            disabled={confirm !== c.name}
            onClick={async () => {
              if (await act(() => api.post(`/api/cloud/clients/${c.id}/delete`, { confirm }), "Deleted")) {
                onDone();
                onClose();
              }
            }}
          >
            Delete permanently
          </button>
        </>
      }
    >
      <p>
        “{c.name}” and its {c.contacts} contacts and all other data will be <strong>permanently deleted immediately</strong>. Export anything you need first (Data and account → Export; this applies to all accounts).
      </p>
      <Field label={`Type “${c.name}” to confirm`}>
        <Input value={confirm} onChange={setConfirm} />
      </Field>
    </Modal>
  );
}

function Branding({ reload }: { reload: () => void }) {
  const b = useLoad(() => api.get<Record<string, string>>('/api/cloud/branding'), []);
  const [v, setV] = useState<Record<string, string> | null>(null);
  if (!b.data) return <Spinner />;
  const cur = v ?? b.data;
  return (
    <div className="card" data-tour="cloud-branding">
      <h3 style={{ marginTop: 0 }}>White label</h3>
      <p className="muted small" style={{ marginTop: 0 }}>Applies to your account and all customer accounts: your name, logo, and color replace the provider’s branding.</p>
      <div className="grid2">
        {BRAND_FIELDS.map(([k, label, ph]) => (
          <Field key={k} label={label}>
            <Input value={cur[k] ?? ''} placeholder={ph} onChange={(x) => setV({ ...cur, [k]: x })} />
          </Field>
        ))}
      </div>
      <button
        className="btn"
        disabled={!v}
        onClick={async () => {
          if (await act(() => api.put('/api/cloud/branding', v), "Saved")) {
            setV(null);
            void b.reload();
            reload();
          }
        }}
      >
        Save
      </button>
    </div>
  );
}

function DomainModal({ c, onClose, onDone }: { c: Client; onClose: () => void; onDone: () => void }) {
  const [domain, setDomain] = useState(c.domain);
  return (
    <Modal
      title={`Sign-in domain for ${c.name}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn"
            onClick={async () => {
              if (await act(() => api.put('/api/cloud/domain', { location_id: c.id, domain }), "Saved")) {
                onDone();
                onClose();
              }
            }}
          >
            Save
          </button>
        </>
      }
    >
      <Field label="Domain" hint="For example, crm.example.com — add a CNAME record with your DNS provider pointing to your provider’s address. A certificate is issued automatically once the domain resolves. Leave blank to use the default domain.">
        <Input value={domain} onChange={setDomain} placeholder="crm.example.com" autoFocus />
      </Field>
    </Modal>
  );
}

export function CloudClients({ me, owner, reload }: { me: CloudMe; owner: boolean; reload: () => void }) {
  const session = useSession();
  const list = useLoad(() => api.get<{ items: Client[]; max: number | null }>('/api/cloud/clients'), []);
  const [add, setAdd] = useState(false);
  const [del, setDel] = useState<Client | null>(null);
  const [dom, setDom] = useState<Client | null>(null);
  const x = list.data;
  if (!x) return <Spinner />;
  const again = () => {
    void list.reload();
    reload();
    void session.reload();
  };
  const full = !!x.max && x.items.length - 1 >= x.max;
  return (
    <>
      <div className="card" data-tour="cloud-clients">
        <div className="saas-subtabs">
          <div>
            <h3 style={{ marginTop: 0 }}>Customer accounts</h3>
            <p className="muted small" style={{ marginTop: 0 }}>
              {x.max ? `Up to ${x.max} customer accounts included (fair use).` : 'Unlimited customer accounts at no extra cost.'} Each account is fully separate; fair-use limits apply per account.
            </p>
          </div>
          {owner && (
            <button className="btn" disabled={full || me.tenant.read_only} onClick={() => setAdd(true)} data-tour="cloud-new-client">
              <Icon name="plus" /> New customer
            </button>
          )}
        </div>
        <div className="table-wrap">
<table className="t">
          <thead>
            <tr>
              <th>Account</th>
              <th>Contacts</th>
              <th>Users</th>
              <th>Emails</th>
              <th>Domain</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {x.items.map((c) => (
              <tr key={c.id}>
                <td>
                  {c.name} {c.primary && <Badge tone="blue">Primary account</Badge>}
                </td>
                <td>{c.contacts.toLocaleString('en-US')}</td>
                <td>{c.users}</td>
                <td style={{ minWidth: 150 }}>
                  <MeterBar label="" m={c.meters.emails} />
                </td>
                <td>{c.domain ? <span className="mono">{c.domain}</span> : <span className="muted">–</span>} {c.domain_status && <Badge tone={c.domain_status.status === 'active' ? 'green' : 'yellow'}>{c.domain_status.status === 'active' ? 'HTTPS active' : 'Waiting for DNS'}</Badge>}</td>
                <td className="nowrap" style={{ textAlign: 'right' }}>
                  {c.id !== session.locationId && (
                    <button className="btn small secondary" onClick={() => session.switchLocation(c.id)}>
                      Open
                    </button>
                  )}{' '}
                  {owner && me.tenant.entitlements.custom_domain && (
                    <button className="btn small ghost" onClick={() => setDom(c)}>
                      Domain
                    </button>
                  )}{' '}
                  {owner && !c.primary && (
                    <button className="btn small ghost" onClick={() => setDel(c)}>
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
</div>
        {x.items.length < 2 && <Empty>No customer accounts yet. Create your first one.</Empty>}
      </div>
      {owner && <Branding reload={again} />}
      {add && <NewClient onClose={() => setAdd(false)} onDone={again} />}
      {del && <DeleteClient c={del} onClose={() => setDel(null)} onDone={again} />}
      {dom && <DomainModal c={dom} onClose={() => setDom(null)} onDone={again} />}
    </>
  );
}

