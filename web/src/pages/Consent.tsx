import { useEffect, useState } from 'react';
import { api, dt } from '../api';
import { PageSuspense, lazyPages } from '../lazy';
import { Badge, Check, Empty, Field, Input, Select, Spinner, Tabs, Textarea, act, useLoad } from '../ui';
import { LegalNotice } from './ConsentKit';
import { MoreFields } from '../areas/fields';

const { CmpEditor } = lazyPages(() => import('./ConsentCmp'), 'CmpEditor');
const { LegalWizard } = lazyPages(() => import('./ConsentLegal'), 'LegalWizard');
const { CheckoutLaw } = lazyPages(() => import('./ConsentCheckout'), 'CheckoutLaw');

/**
 * Settings → Consent & Legal: consent ledger settings (send rule, double opt-in), the cookie banner, the legal text
 * generators, the checkout rules and the log. Everything here is German-law oriented and says so – and says "keine Rechtsberatung".
 */

const SOURCES: [string, string, string][] = [
  ['form', "Forms", 'Only forms that request consent (Form → Settings → Consent).'],
  ['funnel', "Funnels & websites", 'Forms submitted on a funnel page.'],
  ['webinar', "Webinar sign-up", 'The webinar registration page (consent to reminders).'],
  ['community', 'Community sign-up', 'Join page with a consent statement.'],
  ['import', 'Imports', 'Applies to imports where double opt-in is selected.'],
  ['api', 'API', 'Contacts created through the API with consent.'],
];
const ACTION: Record<string, string> = { granted: 'Granted', confirmed: 'Confirmed', revoked: 'Revoked', declined: 'Declined', expired: 'Expired', reset: 'Reset', legacy: 'Legacy record' };
const CHANNEL: Record<string, string> = { email: 'Email', sms: 'SMS', whatsapp: 'WhatsApp', phone: 'Phone', tracking: 'Tracking' };
const PURPOSE: Record<string, string> = { newsletter: 'Newsletter', marketing: 'Marketing', webinar: 'Webinar', community: 'Community', transactional: 'Service', statistics: 'Analytics', external_media: 'External media', '*': 'All' };

function Overview({ policy }: { policy: string }) {
  const { data } = useLoad(() => api.get('/api/consent/overview'), [policy]);
  if (!data) return null;
  const row = (label: string, n: any) => (
    <div className="stat card" style={{ padding: 12 }}>
      <div className="muted">{label}</div>
      <div className="row small" style={{ gap: 14 }}>
        <span><Badge tone="green">{n.confirmed}</Badge> confirmed</span>
        <span><Badge tone="yellow">{n.pending}</Badge> open</span>
        <span><Badge tone="red">{n.revoked}</Badge> revoked</span>
        <span><Badge>{n.unknown_legacy}</Badge> legacy without proof</span>
        <span><Badge>{n.unknown}</Badge> expired/declined</span>
      </div>
    </div>
  );
  return (
    <>
      <div className="grid2" data-tour="consent-overview">
        {row(`Email (${data.email.total} contacts with an email address)`, data.email)}
        {row(`SMS (${data.sms.total} contacts with a phone number)`, data.sms)}
      </div>
      {data.doi_pending > 0 && <p className="muted small">{data.doi_pending} confirmation emails are waiting for a click.</p>}
    </>
  );
}

function Basics() {
  const { data, reload } = useLoad(() => api.get('/api/consent/settings'), []);
  const [s, setS] = useState<any>();
  useEffect(() => {
    if (data) setS(data.settings);
  }, [data]);
  const log = useLoad(() => api.get('/api/consent/log?limit=60'), []);
  const texts = useLoad(() => api.get('/api/consent/texts'), []);
  const [action, setAction] = useState('');
  if (!s) return <Spinner />;
  const set = (patch: any) => setS({ ...s, ...patch });
  const doi = s.doi;
  const setDoi = (patch: any) => set({ doi: { ...doi, ...patch } });
  const page = (patch: any) => setDoi({ page: { ...doi.page, ...patch } });
  const save = async () => {
    const r = await act(() => api.put('/api/consent/settings', s), "Saved");
    if (r) (setS(r.settings), void reload());
  };
  const rows = (log.data ?? []).filter((e: any) => !action || e.action === action);
  return (
    <>
      <LegalNotice />
      <Overview policy={s.policy} />
      <div className="card" style={{ marginTop: 14 }} data-tour="consent-policy">
        <h2>Marketing send policy</h2>
        <p className="muted">
          Campaigns and automations check consent before each marketing send. Service messages (such as invoices and appointments) are exempt.
        </p>
        <Field label="Who can receive marketing?">
          <Select
            value={s.policy}
            onChange={(v) => set({ policy: v })}
            options={[
              ['legacy', 'Confirmed contacts and legacy records without proof (default; existing lists are unchanged)'],
              ['confirmed', 'Only contacts with confirmed consent (recommended)'],
            ]}
          />
        </Field>
        {s.policy === 'legacy' && <p className="muted small">Note: You assume the risk for legacy records without proof. New form sign-ups should confirm by double opt-in; switch to “confirmed only” once your lists are clean.</p>}
        {s.policy_changed_at && <p className="muted small">Last changed: {dt(s.policy_changed_at)}</p>}
      </div>

      <div className="card" data-tour="consent-doi">
        <h2>Double opt-in</h2>
        <p className="muted">The person receives an email with a confirmation link. Consent becomes valid only after they click the button on the confirmation page; email scanners that open links do not confirm consent.</p>
        <Field label="Require double opt-in for">
          <div>
            {SOURCES.map(([k, l, h]) => (
              <Check key={k} checked={!!doi.sources[k]} onChange={(v) => setDoi({ sources: { ...doi.sources, [k]: v } })} label={<><strong>{l}</strong> <span className="muted small">– {h}</span></>} />
            ))}
          </div>
        </Field>
        <p className="muted small">You can override this per form (Forms → Settings → Consent).</p>
        <MoreFields id="consent-doi-texts" label="Confirmation email, page, and time limits" values={[doi.page.redirect_url]}>
        <div className="grid2">
          <Field label="Send reminder after … hours (0 = none)">
            <Input type="number" value={doi.reminder_hours} onChange={(v) => setDoi({ reminder_hours: Number(v) })} />
          </Field>
          <Field label="Link expires after … hours">
            <Input type="number" value={doi.expiry_hours} onChange={(v) => setDoi({ expiry_hours: Number(v) })} />
          </Field>
        </div>
        <Field label="Confirmation email subject">
          <Input value={doi.subject} onChange={(v) => setDoi({ subject: v })} />
        </Field>
        <Field label="Confirmation email body" hint="Placeholders: {{contact.first_name}}, {{location.name}}, {{confirm_url}}, {{purpose_text}}, {{expires}}, {{consent_text}}. Must include the {{confirm_url}} link.">
          <Textarea rows={9} value={doi.body} onChange={(v) => setDoi({ body: v })} />
        </Field>
        <h3>Confirmation page</h3>
        <div className="grid2">
          <Field label="Heading"><Input value={doi.page.title} onChange={(v) => page({ title: v })} /></Field>
          <Field label="Button"><Input value={doi.page.button} onChange={(v) => page({ button: v })} /></Field>
        </div>
        <Field label="Text"><Textarea value={doi.page.text} onChange={(v) => page({ text: v })} /></Field>
        <div className="grid2">
          <Field label="After confirmation: heading"><Input value={doi.page.success_title} onChange={(v) => page({ success_title: v })} /></Field>
          <Field label="…weiterleiten zu (optional)"><Input value={doi.page.redirect_url} onChange={(v) => page({ redirect_url: v })} placeholder="https://…" /></Field>
        </div>
        <Field label="After confirmation: text"><Textarea value={doi.page.success_text} onChange={(v) => page({ success_text: v })} /></Field>
        <div className="grid2">
          <Field label="Expired link: heading"><Input value={doi.page.expired_title} onChange={(v) => page({ expired_title: v })} /></Field>
          <Field label="Expired link: text"><Input value={doi.page.expired_text} onChange={(v) => page({ expired_text: v })} /></Field>
        </div>
        </MoreFields>
        <Check checked={s.footer_link} onChange={(v) => set({ footer_link: v })} label="Add a settings page link (choose channels and purposes individually) beside “Unsubscribe” in marketing emails" />
        <p>
          <button className="btn" onClick={save} data-tour="consent-save">
            Save
          </button>
        </p>
      </div>

      <div className="card" data-tour="consent-log">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2>Recent events</h2>
          <Select value={action} onChange={setAction} placeholder="All events" options={Object.entries(ACTION)} />
        </div>
        {!rows.length ? (
          <Empty>No consent events yet.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>When</th><th>Contact</th><th>Channel · purpose</th><th>Event</th><th>Source</th></tr></thead>
              <tbody>
                {rows.map((e: any) => (
                  <tr key={e.id}>
                    <td className="small" style={{ whiteSpace: 'nowrap' }}>{dt(e.created_at)}</td>
                    <td><a href={`/app/contacts/${e.contact_id}`}>{[e.first_name, e.last_name].filter(Boolean).join(' ') || e.email || e.contact_id}</a></td>
                    <td className="small">{CHANNEL[e.channel] ?? e.channel} · {PURPOSE[e.purpose] ?? e.purpose}</td>
                    <td><Badge tone={e.action === 'revoked' || e.action === 'expired' ? 'red' : e.action === 'granted' && e.doi_required ? 'yellow' : e.action === 'granted' || e.action === 'confirmed' ? 'green' : 'gray'}>{e.action === 'granted' && e.doi_required ? 'Requested' : ACTION[e.action] ?? e.action}</Badge></td>
                    <td className="small">{e.source_label || e.source_kind}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Consent text versions</h2>
        <p className="muted small">Every consent statement shown to a visitor is stored with its version and attached to the event. Changing the text creates a new version.</p>
        {!texts.data?.length ? (
          <Empty>No consent text saved yet.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Source</th><th>Version</th><th>Since</th><th>Text</th></tr></thead>
              <tbody>
                {texts.data.slice(0, 40).map((x: any) => (
                  <tr key={x.id}>
                    <td className="small">{x.key}</td>
                    <td>V{x.version}</td>
                    <td className="small">{dt(x.created_at)}</td>
                    <td className="small muted">{x.text.length > 160 ? `${x.text.slice(0, 160)}…` : x.text}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

export function ConsentSettings() {
  const [tab, setTab] = useState('basics');
  return (
    <div data-tour="settings-consent">
      <Tabs tabs={[['basics', "Consent"], ['cmp', 'Cookie banner'], ['legal', 'Legal texts'], ['checkout', 'Checkout']]} value={tab} onChange={setTab} />
      {tab === 'basics' && <Basics />}
      <PageSuspense>
        {tab === 'cmp' && <CmpEditor />}
        {tab === 'legal' && <LegalWizard />}
        {tab === 'checkout' && <CheckoutLaw />}
      </PageSuspense>
    </div>
  );
}
