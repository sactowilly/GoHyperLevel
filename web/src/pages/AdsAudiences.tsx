import { useEffect, useState } from 'react';
import { api, dt } from '../api';
import { Icon } from '../icons';
import { Badge, Check, Empty, Field, Input, Link, Select, Spinner, TagInput, Textarea, act, confirmAsk, useLoad } from '../ui';
import { AdsModal, PlatformBadge, type Platform } from './AdsKit';
import { MoreFields } from '../areas/fields';
import { GoogleLeadsCard } from './GoogleLeads';

/** Audiences (customer lists from smart lists, lookalikes) and lead forms (instant forms, lead import). */

// --- audiences ---------------------------------------------------------------------------------------------------

export function AdsAudiences() {
  const { data, loading, reload } = useLoad(() => api.get<any[]>('/api/ads/audiences'), []);
  const [modal, setModal] = useState<null | { kind: 'new' } | { kind: 'sync' | 'lookalike'; a: any }>(null);
  return (
    <>
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <h2 style={{ margin: 0 }}>Audiences from smart lists</h2>
            <p className="muted small" style={{ margin: '4px 0 0' }}>
              Send your contacts to Meta as a Custom Audience or to Google as Customer Match. Only SHA-256 hashes are transferred. Meta can use them to create lookalike audiences.
            </p>
          </div>
          <button className="btn" data-tour="ads-audience-new" onClick={() => setModal({ kind: 'new' })}>
            + Audience
          </button>
        </div>
      </div>
      {loading && !data ? (
        <Spinner />
      ) : !data?.length ? (
        <Empty>No audiences yet. Create a smart list under Contacts, then turn it into an audience.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="t">
            <thead>
              <tr>
                <th>Audience</th>
                <th>Source</th>
                <th>Status</th>
                <th className="num">Sent</th>
                <th>Last sync</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.map((a) => (
                <tr key={a.id}>
                  <td>
                    <PlatformBadge platform={a.platform} /> <strong>{a.name}</strong>
                    {a.kind === 'lookalike' && <span className="muted small"> · Lookalike {a.country} {a.ratio ? `${Math.round(a.ratio * 100)} %` : ''}</span>}
                  </td>
                  <td className="muted">{a.kind === 'lookalike' ? 'from an audience' : a.smart_list_name ? `Smart list “${a.smart_list_name}”` : '–'}</td>
                  <td>
                    <Badge tone={a.status === 'ready' ? 'green' : a.status === 'error' ? 'red' : 'gray'}>{a.status === 'ready' ? 'Ready' : a.status === 'error' ? 'Error' : 'Syncing'}</Badge>
                    {a.last_error && <div className="small" style={{ color: 'var(--red)' }}>{a.last_error}</div>}
                  </td>
                  <td className="num">{a.kind === 'lookalike' ? '–' : `${a.sent}${a.skipped ? ` (${a.skipped} skipped)` : ''}`}</td>
                  <td className="muted">{dt(a.last_sync_at)}</td>
                  <td className="ads-actions">
                    {a.kind === 'customer_list' && a.smart_list_id && (
                      <button className="btn small secondary" onClick={() => setModal({ kind: 'sync', a })}>
                        Refresh
                      </button>
                    )}
                    {a.platform === 'meta' && a.kind === 'customer_list' && a.status === 'ready' && (
                      <button className="btn small secondary" onClick={() => setModal({ kind: 'lookalike', a })}>
                        Lookalike
                      </button>
                    )}
                    <button className="btn small ghost" onClick={async () => confirmAsk(`Delete audience “${a.name}”${a.platform_id ? ' from the ad platform too' : ''}?`) && (await act(() => api.del(`/api/ads/audiences/${a.id}`), "Deleted"), reload())}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small">
        Meta requires at least 100 matching people. Google requires at least 1,000, depending on the list. New Google lists can take up to 48 hours to populate. Unsubscribed contacts (“Do not disturb”) are never transferred.
      </p>
      {modal?.kind === 'new' && <AudienceModal onClose={() => setModal(null)} onDone={() => (setModal(null), reload())} />}
      {modal?.kind === 'sync' && <AudienceModal sync={modal.a} onClose={() => setModal(null)} onDone={() => (setModal(null), reload())} />}
      {modal?.kind === 'lookalike' && <LookalikeModal a={modal.a} onClose={() => setModal(null)} onDone={() => (setModal(null), reload())} />}
    </>
  );
}

const CONSENT = 'I confirm that the contacts in this list agreed to the use of their data for advertising. Only SHA-256 hashes of email, phone, and name are transferred.';

function AudienceModal({ sync, onClose, onDone }: { sync?: any; onClose: () => void; onDone: () => void }) {
  const lists = useLoad(() => api.get<any[]>('/api/smart-lists').catch(() => []), []);
  const conns = useLoad(() => api.get<any>('/api/ads/overview').catch(() => null), []);
  const [platform, setPlatform] = useState<Platform>(sync?.platform ?? 'meta');
  const [name, setName] = useState('');
  const [list, setList] = useState(sync?.smart_list_id ?? '');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<any>(null);
  useEffect(() => {
    if (!list) return setPreview(null);
    api.get(`/api/ads/audiences/preview?platform=${platform}&smart_list_id=${list}`).then(setPreview).catch(() => setPreview(null));
  }, [list, platform]);
  const go = async () => {
    setBusy(true);
    const r = await act(() => (sync ? api.post(`/api/ads/audiences/${sync.id}/sync`, { consent }) : api.post('/api/ads/audiences', { platform, name, smart_list_id: list, consent })), sync ? 'Audience refreshed' : 'Audience created');
    setBusy(false);
    if (r) onDone();
  };
  return (
    <AdsModal
      title={sync ? `Refresh audience “${sync.name}”` : 'Create audience from smart list'}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={busy || !consent || !list || (!sync && !name.trim()) || !preview?.usable} onClick={go}>
            {busy ? 'Sending…' : sync ? 'Send now' : 'Create and send'}
          </button>
        </>
      }
    >
      {!sync && (
        <>
          <Field label="Platform">
            <Select value={platform} onChange={(v) => setPlatform(v as Platform)} options={[['meta', `Meta${conns.data && !conns.data.connected.meta ? ' (not connected)' : ''}`], ['google', `Google Ads${conns.data && !conns.data.connected.google ? ' (not connected)' : ''}`]]} />
          </Field>
          <Field label="Name">
            <Input value={name} onChange={setName} placeholder="e.g. Existing customers" />
          </Field>
        </>
      )}
      <Field label="Smart list" hint="Contacts currently included in the smart list">
        <Select value={list} onChange={setList} placeholder="– choose –" options={(lists.data ?? []).map((l) => [l.id, l.name] as [string, string])} />
      </Field>
      {preview && (
        <p className="small">
          <strong>{preview.usable}</strong> of {preview.total} contacts will be sent
          {preview.skipped.opted_out > 0 && ` · ${preview.skipped.opted_out} unsubscribed`}
          {preview.skipped.no_identifier > 0 && ` · ${preview.skipped.no_identifier} without email or phone`}.
        </p>
      )}
      <Check checked={consent} onChange={setConsent} label={CONSENT} />
    </AdsModal>
  );
}

function LookalikeModal({ a, onClose, onDone }: { a: any; onClose: () => void; onDone: () => void }) {
  const [country, setCountry] = useState('DE');
  const [ratio, setRatio] = useState('1');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const r = await act(() => api.post(`/api/ads/audiences/${a.id}/lookalike`, { country, ratio: Number(ratio) / 100 }), 'Lookalike audience created; Meta may take up to 24 hours to build it');
    setBusy(false);
    if (r) onDone();
  };
  return (
    <AdsModal
      title="Create lookalike audience"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={busy || country.length !== 2} onClick={go}>
            Create lookalike
          </button>
        </>
      }
    >
      <p>
        Meta finds people similar to the contacts in <strong>“{a.name}”</strong>.
      </p>
      <div className="grid2">
        <Field label="Country" hint="Two-letter code, for example US">
          <Input value={country} onChange={(v) => setCountry(v.toUpperCase().slice(0, 2))} />
        </Field>
        <Field label="Size" hint="1% = most similar; 20% = broader">
          <Select value={ratio} onChange={setRatio} options={['1', '2', '3', '5', '10', '15', '20'].map((v) => [v, `${v} %`] as [string, string])} />
        </Field>
      </div>
    </AdsModal>
  );
}

// --- leads ------------------------------------------------------------------------------------------------------------

const QUESTION_LABEL: Record<string, string> = { FULL_NAME: 'Full name', FIRST_NAME: 'First name', LAST_NAME: 'Last name', EMAIL: 'Email', PHONE: 'Phone', CITY: 'City', ZIP: 'ZIP code', STREET_ADDRESS: 'Street address', COMPANY_NAME: 'Company', JOB_TITLE: 'Job title', STATE: 'State', COUNTRY: 'Country', DOB: 'Birthday', GENDER: 'Gender' };
const STANDARD: [string, string][] = [['FULL_NAME', 'Full name'], ['EMAIL', 'Email'], ['PHONE', 'Phone'], ['CITY', 'City'], ['ZIP', 'ZIP code'], ['COMPANY_NAME', 'Company']];

export function LeadFormModal({ onClose, onCreated }: { onClose: () => void; onCreated: (f: any) => void }) {
  const [f, setF] = useState({ name: '', headline: '', description: '', privacy_url: '', thank_title: 'Thank you!', thank_body: 'We will be in touch.', thank_url: '' });
  const [std, setStd] = useState<string[]>(['FULL_NAME', 'EMAIL', 'PHONE']);
  const [custom, setCustom] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF({ ...f, [k]: v });
  const go = async () => {
    setBusy(true);
    const r = await act(
      () =>
        api.post('/api/ads/leadforms', {
          name: f.name,
          headline: f.headline,
          description: f.description,
          questions: [...std, ...custom.filter(Boolean).map((label) => ({ type: 'CUSTOM', label }))],
          privacy_url: f.privacy_url,
          thank_you: { title: f.thank_title, body: f.thank_body, url: f.thank_url },
        }),
      'Instant form created in Meta',
    );
    setBusy(false);
    if (r) onCreated(r);
  };
  return (
    <AdsModal
      title="New instant form"
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={busy || !f.name.trim() || !f.privacy_url.trim() || !std.length} onClick={go}>
            {busy ? 'Creating…' : 'Create in Meta'}
          </button>
        </>
      }
    >
      <div className="grid2">
        <Field label="Form name" hint="Only visible internally">
          <Input value={f.name} onChange={(v) => set('name', v)} placeholder="Fall trial lesson" />
        </Field>
        <Field label="Privacy policy URL (required)" hint="Must start with https://">
          <Input value={f.privacy_url} onChange={(v) => set('privacy_url', v)} placeholder="https://" />
        </Field>
      </div>
      <h3>Questions</h3>
      <div className="ads-langs">
        {STANDARD.map(([k, label]) => (
          <Check key={k} checked={std.includes(k)} onChange={(v) => setStd(v ? [...std, k] : std.filter((x) => x !== k))} label={label} />
        ))}
      </div>
      {/* Simple mode: headline, short text, custom questions, and thank-you page behind one toggle */}
      <MoreFields id="ads-leadform" values={[f.headline, f.description, custom, f.thank_title !== 'Danke!', f.thank_body !== 'Wir melden uns bei dir.', f.thank_url]}>
        <div className="grid2">
          <Field label="Headline (optional)">
            <Input value={f.headline} onChange={(v) => set('headline', v)} maxLength={60} />
          </Field>
          <Field label="Short description (optional)">
            <Input value={f.description} onChange={(v) => set('description', v)} />
          </Field>
        </div>
        <Field label="Custom questions" hint="Answers are saved as a contact field and in the contact note">
          <TagInput value={custom} onChange={setCustom} placeholder="Question + Enter, e.g. What experience do you have?" />
        </Field>
        <h3>Thank-you page</h3>
        <div className="grid2">
          <Field label="Title">
            <Input value={f.thank_title} onChange={(v) => set('thank_title', v)} maxLength={60} />
          </Field>
          <Field label="Link (optional)">
            <Input value={f.thank_url} onChange={(v) => set('thank_url', v)} placeholder="https://" />
          </Field>
        </div>
        <Field label="Text">
          <Textarea rows={2} value={f.thank_body} onChange={(v) => set('thank_body', v)} />
        </Field>
      </MoreFields>
    </AdsModal>
  );
}

export function AdsLeads() {
  const status = useLoad(() => api.get<any>('/api/ads/leads/status').catch(() => null), []);
  const forms = useLoad(() => api.get<any[]>('/api/ads/leadforms').catch(() => []), []);
  const leads = useLoad(() => api.get<any[]>('/api/ads/leads').catch(() => []), []);
  const [newForm, setNewForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tags, setTags] = useState<string[] | null>(null);
  const s = status.data;
  const run = async (fn: () => Promise<any>, ok: string) => {
    setBusy(true);
    const r = await act(fn, ok);
    setBusy(false);
    status.reload();
    leads.reload();
    return r;
  };
  if (status.loading && !s) return <Spinner />;
  return (
    <>
      <div className="card" data-tour="ads-leads-enable">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ margin: 0 }}>Leads from Meta ads</h2>
            <p className="muted small" style={{ margin: '4px 0 0' }}>
              Each submission creates or updates a contact, saves answers as a note, records the campaign as the source, and can trigger automations with the “New lead from ad” trigger.
            </p>
          </div>
          {s?.enabled ? <Badge tone="green">Import on</Badge> : <Badge>Import off</Badge>}
        </div>
        {!s?.page ? (
          <p className="muted">
            Connect a Facebook page under <Link to="ads/connections">Connections</Link>, enable “Lead forms,” and select the page.
          </p>
        ) : (
          <>
            <p className="small">
              Page: <strong>{s.page.name || s.page.id}</strong>
              {!s.page_token && <span style={{ color: 'var(--red)' }}> · no page access; reconnect with “Lead forms” enabled</span>}
              {s.polled_at && <span className="muted"> · last checked {dt(s.polled_at)}</span>}
            </p>
            <Field label="Tags for new leads" hint="Also triggers “Tag added” automations">
              <TagInput value={tags ?? s.tags} onChange={setTags} placeholder="Tag + Enter" />
            </Field>
            <div className="actions">
              {!s.enabled ? (
                <button className="btn" disabled={busy || !s.page_token} onClick={() => run(async () => { const r = await api.post('/api/ads/leads/enable', { tags: tags ?? s.tags }); if (r.warning) await act(() => Promise.reject(new Error(r.warning))); return r; }, 'Lead import enabled')}>
                  Enable lead import
                </button>
              ) : (
                <>
                  <button className="btn secondary" disabled={busy || !tags} onClick={() => run(() => api.put('/api/ads/leads/settings', { tags }), "Saved")}>
                    Save tags
                  </button>
                  <button className="btn secondary" disabled={busy} onClick={() => run(() => api.post('/api/ads/leads/poll', {}), 'Leads checked')}>
                    <Icon name="refresh" /> Check now
                  </button>
                  <button className="btn ghost" disabled={busy} onClick={() => confirmAsk('Turn off lead import?') && run(() => api.post('/api/ads/leads/disable', {}), 'Disabled')}>
                    Turn off
                  </button>
                </>
              )}
            </div>
            <details className="ads-more">
              <summary>Set up the Meta webhook (once per Meta app)</summary>
              <p className="small">
                In your Meta app, open Webhooks, select the <em>Page</em> object, enter callback URL <code>{s.webhook_url}</code> and verification token <code>{s.verify_token}</code>, then subscribe to the <code>leadgen</code> field. Without a webhook, HyperLevel checks for leads every 10 minutes. See docs/ads-manager.md.
              </p>
            </details>
          </>
        )}
      </div>

      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>Instant forms</h2>
          <button className="btn" disabled={!s?.page_token} onClick={() => setNewForm(true)}>
            + Form
          </button>
        </div>
        {(forms.data ?? []).length === 0 ? (
          <p className="muted">No HyperLevel forms yet. Create one and select it in your campaign.</p>
        ) : (
          <div className="table-wrap" style={{ marginTop: 10 }}>
            <table className="t">
              <thead>
                <tr>
                  <th>Form</th>
                  <th>Questions</th>
              <th>Created</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {forms.data!.map((f) => (
                  <tr key={f.id}>
                    <td>
                      <strong>{f.name}</strong>
                    </td>
                    <td className="muted">{(f.spec?.questions ?? []).map((q: any) => (typeof q === 'string' ? QUESTION_LABEL[q] ?? q : q.label)).join(', ')}</td>
                    <td className="muted">{dt(f.created_at)}</td>
                    <td className="ads-actions">
                      <button className="btn small ghost" onClick={async () => confirmAsk(`Formular „${f.name}“ archivieren?`) && (await act(() => api.del(`/api/ads/leadforms/${f.id}`), "Archived"), forms.reload())}>
                        Archive
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(leads.data ?? []).length > 0 && (
        <div className="card">
          <h2>Zuletzt importierte Leads</h2>
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Contact</th>
                  <th>Campaign</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {leads.data!.slice(0, 20).map((l) => (
                  <tr key={l.leadgen_id}>
                    <td className="muted">{dt(l.created_at)}</td>
                    <td>{l.contact_id ? <Link to={`contacts/${l.contact_id}`}>{[l.first_name, l.last_name].filter(Boolean).join(' ') || l.email || "Contact"}</Link> : '–'}</td>
                    <td className="muted">{l.campaign_name || '–'}</td>
                    <td>
                      <Badge tone={l.status === 'imported' ? 'green' : l.status === 'failed' ? 'red' : 'gray'}>{l.status === 'imported' ? 'importiert' : l.status === 'failed' ? "Error" : 'übersprungen'}</Badge>
                      {l.error && <span className="muted small"> {l.error}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {newForm && <LeadFormModal onClose={() => setNewForm(false)} onCreated={() => (setNewForm(false), forms.reload())} />}
      <GoogleLeadsCard />
    </>
  );
}
