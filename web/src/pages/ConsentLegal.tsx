import { useEffect, useState } from 'react';
import { api, currentLocation } from '../api';
import { Badge, Check, Copy, Empty, Field, Input, Modal, Select, Spinner, act, toast, useLoad } from '../ui';
import { LegalNotice } from './ConsentKit';

/** Settings → Consent & Legal → Legal documents: company data, detected services, and draft generators (not legal advice). */

const DOCS: { kind: string; label: string; hint: string; hosted: boolean; funnel: boolean }[] = [
  { kind: 'impressum', label: "Legal notice", hint: 'Provider identification required by Section 5 DDG.', hosted: true, funnel: true },
  { kind: 'datenschutz', label: 'Privacy policy', hint: 'Adapts to the modules you use (forms, webinars, email tracking, payments, embeds, and more).', hosted: true, funnel: true },
  { kind: 'widerruf', label: 'Cancellation policy', hint: 'Includes a model cancellation form for digital content, services, or goods.', hosted: true, funnel: false },
  { kind: 'avv', label: 'Data processing agreement (DPA)', hint: 'Draft under Article 28 GDPR for customers whose data you process.', hosted: false, funnel: false },
  { kind: 'vvt', label: 'Record of processing activities (ROPA)', hint: 'Draft under Article 30 GDPR for internal documentation.', hosted: false, funnel: false },
];

const BASE = '/api/legal/export';

function DocDialog({ doc, onClose }: { doc: (typeof DOCS)[number]; onClose: () => void }) {
  const [opts, setOpts] = useState<Record<string, string>>({ type: 'digital' });
  const [out, setOut] = useState<any>();
  const [busy, setBusy] = useState(false);
  const [funnel, setFunnel] = useState('');
  const funnels = useLoad(() => (doc.funnel ? api.get<any[]>('/api/funnels').catch(() => []) : Promise.resolve([])), []);
  const loc = encodeURIComponent(currentLocation());
  const set = (k: string, v: string) => setOpts({ ...opts, [k]: v });
  const make = async () => {
    setBusy(true);
    const r = await act(() => api.post('/api/legal/generate', { kind: doc.kind, ...opts }));
    setBusy(false);
    if (r) setOut(r);
  };
  useEffect(() => void make(), []);
  const query = new URLSearchParams({ kind: doc.kind, ...opts }).toString();
  const hostedUrl = `${location.origin}/legal/${currentLocation()}/${doc.kind}`;
  const srcDoc = out ? `<!doctype html><meta charset="utf-8"><base target="_blank"><style>body{font:15px/1.55 system-ui,sans-serif;margin:16px;color:#111827}h1{font-size:22px}h2{font-size:17px;margin-top:22px}</style>${out.html}` : '';
  return (
    <Modal title={doc.label} onClose={onClose} wide>
      <div data-tour="legal-doc">
        <LegalNotice />
        {doc.kind === 'widerruf' && (
          <Field label="What do you sell?">
            <Select value={opts.type} onChange={(v) => set('type', v)} options={[['digital', 'Digital content (downloads, courses, software)'], ['service', 'Services'], ['physical', 'Physical goods (shipping)']]} />
          </Field>
        )}
        {doc.kind === 'avv' && (
          <div className="grid2" data-tour="legal-avv">
            <Field label="Controller (your customer) — name"><Input value={opts.controller_name ?? ''} onChange={(v) => set('controller_name', v)} /></Field>
            <Field label="Controller address"><Input value={opts.controller_address ?? ''} onChange={(v) => set('controller_address', v)} /></Field>
            <Field label="Controller representative"><Input value={opts.controller_representative ?? ''} onChange={(v) => set('controller_representative', v)} /></Field>
            <Field label="Service (short description)"><Input value={opts.service ?? ''} onChange={(v) => set('service', v)} placeholder="e.g. provision and operation of the CRM software" /></Field>
          </div>
        )}
        {(doc.kind === 'widerruf' || doc.kind === 'avv') && (
          <p>
            <button className="btn secondary" disabled={busy} onClick={make}>Refresh draft</button>
          </p>
        )}
        {!out ? (
          <Spinner />
        ) : (
          <>
            {out.missing?.length > 0 && (
              <p className="card" style={{ marginBottom: 8 }} data-tour="legal-missing">
                <strong>Still required:</strong> {out.missing.join(', ')}. These fields appear in the text as “[please complete: …]”.
              </p>
            )}
            {out.external && !out.external.used && out.external.reason !== 'Keine externe Quelle eingerichtet' && <p className="muted small">{out.external.reason}</p>}
            <iframe title={doc.label} sandbox="" srcDoc={srcDoc} style={{ width: '100%', height: 420, border: '1px solid var(--line)', borderRadius: 8, background: '#fff' }} />
            <p className="row" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap' }} data-tour="legal-downloads">
              {(['pdf', 'html', 'md', 'txt'] as const).map((f) => (
                <a key={f} className="btn secondary small" href={`${BASE}?${query}&format=${f}&locationId=${loc}`}>
                  {f === 'md' ? 'Markdown' : f.toUpperCase()}
                </a>
              ))}
              <Copy text={out.markdown} label="Copy text" />
            </p>
            {doc.hosted && (
              <p className="muted small">
                Hosted copy (for forms, sales pages, and checkout): <a href={hostedUrl} target="_blank" rel="noopener noreferrer">{hostedUrl}</a> — published once a company name and contact method have been provided.
              </p>
            )}
            {doc.funnel && (
              <div className="card" data-tour="legal-apply">
                <strong>Copy to a website</strong>
                <p className="muted small">Creates the “{doc.label}” page, or replaces it if it still contains the “Insert here” placeholder, and adds a footer link.</p>
                <div className="row" style={{ gap: 8 }}>
                  <Select value={funnel} onChange={setFunnel} placeholder="Choose a funnel or website…" options={(funnels.data ?? []).map((f: any) => [f.id, f.name] as [string, string])} />
                  <button
                    className="btn"
                    disabled={!funnel}
                    onClick={async () => {
                      const r = await act(() => api.post(`/api/legal/funnels/${funnel}/apply`, { kinds: [doc.kind] }));
                      if (r) toast(r.pages.length ? `Copied: ${r.pages.map((p: any) => (p.created ? 'created' : 'updated')).join(', ')}` : 'No changes made — the page already has custom text');
                    }}
                  >
                    Apply
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

export function LegalWizard() {
  const { data, reload } = useLoad(() => api.get('/api/legal/profile'), []);
  const services = useLoad(() => api.get('/api/legal/services'), []);
  const [p, setP] = useState<any>();
  const [open, setOpen] = useState<(typeof DOCS)[number] | null>(null);
  useEffect(() => {
    if (data) setP(data.profile);
  }, [data]);
  if (!p) return <Spinner />;
  const set = (patch: any) => setP({ ...p, ...patch });
  const registered = ['ek', 'ug', 'gmbh', 'ag', 'verein'].includes(p.form);
  const save = async () => {
    const r = await act(() => api.put('/api/legal/profile', p), "Saved");
    if (r) (setP(r.profile), void reload(), void services.reload());
  };
  const setOverride = async (id: string, v: string) => {
    const next = { ...p.overrides };
    if (v === '') delete next[id];
    else next[id] = v === 'on';
    const r = await act(() => api.put('/api/legal/profile', { overrides: next }));
    if (r) (setP(r.profile), void services.reload());
  };
  const ready = !!p.company.trim() && (!!p.email.trim() || !!p.street.trim());
  return (
    <>
      <LegalNotice />
      <div className="card" data-tour="legal-profile">
        <h2>Company details</h2>
        <p className="muted">
          This generates a legal notice, privacy policy, cancellation policy, and data processing agreement. Empty fields appear in the text as “[please complete: …]”; no details are invented.
          {data?.prefilled && " Fields were prefilled from this sub-account's company details."}
        </p>
        <div className="grid2">
          <Field label="Rechtsform"><Select value={p.form} onChange={(v) => set({ form: v })} options={(data.forms as { key: string; label: string }[]).map((f) => [f.key, f.label] as [string, string])} /></Field>
          <Field label="Firma / Name"><Input value={p.company} onChange={(v) => set({ company: v })} /></Field>
          <Field label={registered ? 'Authorized representatives (management / board)' : 'Owner'}><Input value={p.owner} onChange={(v) => set({ owner: v })} /></Field>
          <Field label="Street address"><Input value={p.street} onChange={(v) => set({ street: v })} /></Field>
          <Field label="Postcode"><Input value={p.zip} onChange={(v) => set({ zip: v })} /></Field>
          <Field label="City"><Input value={p.city} onChange={(v) => set({ city: v })} /></Field>
          <Field label="Country"><Input value={p.country} onChange={(v) => set({ country: v })} /></Field>
          <Field label="Email"><Input value={p.email} onChange={(v) => set({ email: v })} /></Field>
          <Field label="Phone"><Input value={p.phone} onChange={(v) => set({ phone: v })} /></Field>
          <Field label="Website"><Input value={p.website} onChange={(v) => set({ website: v })} placeholder="https://…" /></Field>
          {registered && <Field label="Registration court"><Input value={p.register_court} onChange={(v) => set({ register_court: v })} placeholder="e.g. Munich Local Court" /></Field>}
          {registered && <Field label="Registernummer"><Input value={p.register_no} onChange={(v) => set({ register_no: v })} placeholder="HRB 123456" /></Field>}
          <Field label="VAT ID" hint="Enter only if applicable; small businesses can leave this blank."><Input value={p.vat_id} onChange={(v) => set({ vat_id: v })} placeholder="DE123456789" /></Field>
          <Field label="Content editor (§ 18 MStV)" hint="Only for editorial content (blog, newsletter with editorial content)."><Input value={p.responsible} onChange={(v) => set({ responsible: v })} /></Field>
          {p.form === 'freiberuf' && <Field label="Professional title and chamber"><Input value={p.profession} onChange={(v) => set({ profession: v })} /></Field>}
          {p.form === 'freiberuf' && <Field label="Supervisory authority"><Input value={p.authority} onChange={(v) => set({ authority: v })} /></Field>}
        </div>
        <h3>Privacy</h3>
        <div className="grid2">
          <Field label="Data protection officer (name)" hint="Only if one has been appointed."><Input value={p.dpo_name} onChange={(v) => set({ dpo_name: v })} /></Field>
          <Field label="Kontakt Datenschutz (E-Mail)"><Input value={p.dpo_email} onChange={(v) => set({ dpo_email: v })} /></Field>
          <Field label="Hosting / server location"><Input value={p.hosting} onChange={(v) => set({ hosting: v })} placeholder="e.g. hosting provider, data center in Germany" /></Field>
          <Field label="Supervisory authority"><Input value={p.supervisory} onChange={(v) => set({ supervisory: v })} placeholder="e.g. regional data protection authority" /></Field>
        </div>
        <h3>Consumer dispute resolution</h3>
        <div className="grid2">
          <Field label="Participation">
            <Select value={p.dispute} onChange={(v) => set({ dispute: v })} options={[['unwilling', 'Not willing or required to participate'], ['willing', 'Willing to participate in a dispute resolution procedure'], ['none', 'No consumer business (do not disclose)']]} />
          </Field>
          {p.dispute === 'willing' && <Field label="Dispute resolution body (name, address, website)"><Input value={p.dispute_body} onChange={(v) => set({ dispute_body: v })} /></Field>}
        </div>
        <p>
          <button className="btn" onClick={save} data-tour="legal-save">Save</button>
        </p>
      </div>

      <div className="card" data-tour="legal-services">
        <h2>Services in use</h2>
        <p className="muted">
          The privacy policy lists only the services you use. Services are detected from your settings and data. You can enable services used outside HyperLevel (such as a tool in your website code) or disable detected services here.
        </p>
        {!services.data ? (
          <Spinner />
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Service</th><th>Detected</th><th>In policy</th><th>Override</th></tr></thead>
              <tbody>
                {services.data.services.map((s: any) => (
                  <tr key={s.id}>
                    <td>{s.label}</td>
                    <td>{s.detected ? <Badge tone="green">yes</Badge> : <Badge>no</Badge>}</td>
                    <td>{s.active ? <Badge tone="blue">yes</Badge> : <Badge>no</Badge>}</td>
                    <td>
                      <Select value={s.override === null ? '' : s.override ? 'on' : 'off'} onChange={(v) => setOverride(s.id, v)} options={[['', "Automatic"], ['on', 'Always include'], ['off', 'Never include']]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {services.data?.facts?.trackers?.length > 0 && <p className="muted small">Trackers detected in website code: {services.data.facts.trackers.join(', ')}</p>}
        {services.data?.facts?.embeds?.length > 0 && <p className="muted small">Detected embeds: {services.data.facts.embeds.join(', ')}</p>}
      </div>

      <div className="card" data-tour="legal-docs">
        <h2>Documents</h2>
        {!ready && <Empty>Enter and save a company name plus an email address or street address above to enable hosted pages and copying documents to websites. You can preview drafts at any time.</Empty>}
        <div className="grid2">
          {DOCS.map((d) => (
            <div className="card" key={d.kind} style={{ margin: 0 }}>
              <strong>{d.label}</strong>
              <p className="muted small">{d.hint}</p>
              <button className="btn secondary" onClick={() => setOpen(d)} data-tour={`legal-open-${d.kind}`}>View draft</button>
            </div>
          ))}
        </div>
      </div>

      <div className="card" data-tour="legal-external">
        <h2>External document provider (optional)</h2>
        <p className="muted small">Placeholder for services such as eRecht24. Until an integration is configured, no data is retrieved and HyperLevel templates are used.</p>
        <Check checked={p.external.enabled} onChange={(v) => set({ external: { ...p.external, enabled: v } })} label="Use an external provider for legal notices and privacy policies when available" />
        {p.external.enabled && (
          <div className="grid2">
            <Field label="Provider"><Select value={p.external.provider} onChange={(v) => set({ external: { ...p.external, provider: v } })} options={[['erecht24', 'eRecht24']]} /></Field>
            <Field label="Project ID"><Input value={p.external.project} onChange={(v) => set({ external: { ...p.external, project: v } })} /></Field>
            <Field label="API-Schlüssel" hint="Stored encrypted and never shown again."><Input type="password" value={p.external.apiKey} onChange={(v) => set({ external: { ...p.external, apiKey: v } })} /></Field>
          </div>
        )}
        <p><button className="btn secondary" onClick={save}>Save</button></p>
      </div>
      {open && <DocDialog doc={open} onClose={() => setOpen(null)} />}
    </>
  );
}
