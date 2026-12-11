import { useEffect, useRef, useState } from 'react';
import { api, dt } from '../api';
import { Icon } from '../icons';
import { Badge, Check, CodeBox, Field, Input, Select, Spinner, TagInput, act, confirmAsk, useLoad } from '../ui';

/** Workflow trigger "Receive webhook": secret URL, test data, field mapping, signature, and rate limit. */

const TARGETS: [string, string][] = [
  ['email', 'Email'],
  ['phone', "Phone"],
  ['first_name', "First name"],
  ['last_name', "Last name"],
  ['name', 'Name (shared field)'],
  ['company', "Company"],
  ['address', "Address"],
  ['city', 'City'],
  ['postal_code', "Postcode"],
  ['country', "Country"],
  ['website', 'Website'],
  ['source', "Source"],
  ['date_of_birth', "Date of birth"],
  ['tags', 'Tags'],
  ['dnd', "Do not disturb"],
];

/** Suggests a target for a payload path from its last segment. */
export function guessTarget(path: string): string | undefined {
  const k = path.split('.').pop()!.toLowerCase().replace(/[^a-z]/g, '');
  if (/^(email|mail|emailaddress|epost)$/.test(k)) return 'email';
  if (/^(phone|tel|telefon|mobile|handy|phonenumber)$/.test(k)) return 'phone';
  if (/^(firstname|vorname|first|givenname)$/.test(k)) return 'first_name';
  if (/^(lastname|nachname|last|surname|familyname)$/.test(k)) return 'last_name';
  if (/^(name|fullname)$/.test(k)) return 'name';
  if (/^(company|firma|organization|organisation)$/.test(k)) return 'company';
  if (/^(city|ort|stadt)$/.test(k)) return 'city';
  if (/^(zip|plz|postalcode|postcode)$/.test(k)) return 'postal_code';
  if (/^(country|land)$/.test(k)) return 'country';
  if (/^(website|url|homepage)$/.test(k)) return 'website';
  if (/^(tags|labels)$/.test(k)) return 'tags';
  return undefined;
}

export function InboundWebhookTrigger({ workflowId }: { workflowId: string }) {
  const cfg = useLoad(() => api.get<any>(`/api/inbound-webhooks/${workflowId}`), [workflowId]);
  const [mapping, setMapping] = useState<{ from: string; to: string }[] | null>(null);
  const [tags, setTags] = useState<string[] | null>(null);
  const [capture, setCapture] = useState(0);
  const [secret, setSecret] = useState('');
  const [preview, setPreview] = useState<any>();
  const [waiting, setWaiting] = useState(false);
  const seen = useRef('');
  const c = cfg.data;
  useEffect(() => {
    if (!c) return;
    setMapping((m) => m ?? c.mapping);
    setTags((t) => t ?? c.tags);
  }, [c]);
  useEffect(() => {
    if (!waiting) return;
    seen.current = c?.captures?.[0]?.id ?? '';
    let n = 0;
    const timer = setInterval(async () => {
      n++;
      const next = await api.get<any>(`/api/inbound-webhooks/${workflowId}`).catch(() => null);
      if (next) cfg.setData(next);
      if ((next && next.captures[0]?.id && next.captures[0].id !== seen.current) || n > 40) setWaiting(false);
    }, 3000);
    return () => clearInterval(timer);
  }, [waiting]);
  if (!c || !mapping || !tags) return <Spinner />;
  const cap = c.captures[Math.min(capture, c.captures.length - 1)];
  const fields: { path: string; sample: string }[] = cap?.fields ?? [];
  const targets: [string, string][] = [...TARGETS, ...c.custom_fields.map((f: any) => [`custom.${f.key}`, `Custom field: ${f.label}`] as [string, string])];
  const save = async (patch: any, ok = "Saved") => {
    const r = await act(() => api.put(`/api/inbound-webhooks/${workflowId}`, patch), ok);
    if (r) cfg.setData(r);
    return r;
  };
  const auto = () => {
    const used = new Set(mapping.map((m) => m.to));
    const add = fields.map((f) => ({ from: f.path, to: guessTarget(f.path) ?? '' })).filter((m) => m.to && !used.has(m.to) && (used.add(m.to), true));
    setMapping([...mapping, ...add]);
  };
  const dirty = JSON.stringify(mapping) !== JSON.stringify(c.mapping) || JSON.stringify(tags) !== JSON.stringify(c.tags);
  return (
    <div className="inbound">
      <Field label="Webhook URL (POST with JSON)" tour="inbound-url">
        <CodeBox text={c.url} />
      </Field>
      <div className="row inbound-meta">
        <span className="muted small">
          {c.hits ? `${c.hits} ${c.hits === 1 ? 'request' : 'requests'} · last request ${dt(c.last_at)}: ${c.last_status}` : 'Not called yet'}
        </span>
        <button className="btn small ghost" onClick={() => confirmAsk("Generate a new URL? The old one will stop working.") && act(() => api.post(`/api/inbound-webhooks/${workflowId}/rotate`, {}), 'URL regenerated').then((r) => r && cfg.setData(r))}>
          Regenerate URL
        </button>
      </div>
      {!c.active && <p className="inbound-warn small">This workflow is inactive. Requests will only be saved as test data (409 response).</p>}
      <Check checked={c.capture} onChange={(v) => save({ capture: v }, v ? 'Test mode enabled' : 'Test mode disabled')} label="Test mode – save test data only; do not run the workflow" />

      <div className="inbound-box" data-tour="inbound-test">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <strong>Test data</strong>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn small secondary" disabled={waiting} onClick={() => setWaiting(true)}>
              {waiting ? 'Waiting for a request …' : 'Wait for test data'}
            </button>
            {c.captures.length > 0 && (
              <button className="btn small ghost" aria-label="Delete test data" onClick={() => act(() => api.del(`/api/inbound-webhooks/${workflowId}/captures`)).then((r) => r && cfg.setData(r))}>
                <Icon name="trash" />
              </button>
            )}
          </div>
        </div>
        {c.captures.length ? (
          <>
            {c.captures.length > 1 && (
              <Select value={String(capture)} onChange={(v) => setCapture(Number(v))} options={c.captures.map((x: any, i: number) => [String(i), `${dt(x.created_at)}${x.signed ? ' · signed' : ''}`])} />
            )}
            <pre className="hook-pre inbound-pre">{JSON.stringify(cap.payload, null, 2)}</pre>
          </>
        ) : (
          <p className="muted small">Send a request to the URL. The five latest requests will appear here and provide fields for mapping.</p>
        )}
      </div>

      <div className="inbound-box" data-tour="inbound-map">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <strong>Field mapping</strong>
          {fields.length > 0 && (
            <button className="btn small secondary" onClick={auto}>
              Map automatically
            </button>
          )}
        </div>
        <p className="muted small">Without a mapping, email, phone, first_name, last_name, name, company, tags, and other supported fields are read directly from the JSON payload (or its “contact” object).</p>
        <datalist id={`inbound-paths-${workflowId}`}>
          {fields.map((f) => (
            <option key={f.path} value={f.path}>
              {f.sample}
            </option>
          ))}
        </datalist>
        {mapping.map((m, i) => (
          <div key={i} className="inbound-map">
            <Input value={m.from} onChange={(v) => setMapping(mapping.map((x, j) => (j === i ? { ...x, from: v } : x)))} placeholder="JSON field, e.g. customer.email" list={`inbound-paths-${workflowId}`} aria-label="JSON field" />
            <Select value={m.to} onChange={(v) => setMapping(mapping.map((x, j) => (j === i ? { ...x, to: v } : x)))} placeholder="Choose destination field" options={targets} />
            <button className="btn small ghost" aria-label="Remove mapping" onClick={() => setMapping(mapping.filter((_, j) => j !== i))}>
              ✕
            </button>
          </div>
        ))}
        <button className="btn small ghost" onClick={() => setMapping([...mapping, { from: '', to: '' }])}>
          + Add mapping
        </button>
        <Field label="Additional tags for each contact">
          <TagInput value={tags} onChange={setTags} />
        </Field>
        <div className="row" style={{ gap: 6 }}>
          <button className="btn small" disabled={!dirty} onClick={() => save({ mapping: mapping.filter((m) => m.from && m.to), tags })}>
            Save mapping
          </button>
          <button
            className="btn small secondary"
            disabled={!c.captures.length}
            onClick={async () => setPreview(await act(() => api.post(`/api/inbound-webhooks/${workflowId}/preview`, { capture_id: cap?.id, mapping: mapping.filter((m) => m.from && m.to) })))}
          >
            Preview
          </button>
        </div>
        {preview && (
          <div className="inbound-preview">
            {preview.ok ? <Badge tone="green">Contact will be created or updated</Badge> : <Badge tone="red">Email, phone, or name is required; this request would be rejected</Badge>}
            <pre className="hook-pre">{JSON.stringify({ ...preview.contact, tags: preview.tags }, null, 2)}</pre>
          </div>
        )}
      </div>

      <div className="inbound-box" data-tour="inbound-security">
        <strong>Security</strong>
        <div className="grid2" style={{ marginTop: 8 }}>
          <Field label="Maximum requests per minute">
            <Input type="number" min={1} max={600} value={c.rate_limit} onChange={(v) => cfg.setData({ ...c, rate_limit: v })} onBlur={() => save({ rate_limit: Number(c.rate_limit) || 60 })} />
          </Field>
          <Field label="HMAC signature">
            {c.signature.enabled ? (
              <div>
                <Badge tone="green">Required</Badge> <small className="muted">Secret {c.signature.hint}</small>
              </div>
            ) : (
              <div className="muted small">Off – anyone with the URL can send requests</div>
            )}
          </Field>
        </div>
        {secret && (
          <>
            <p className="small">Shown only once. Add this as the signature secret in the sending tool:</p>
            <CodeBox text={secret} />
          </>
        )}
        <p className="muted small">
          Header <code>X-Signature-256: sha256=&lt;HMAC-SHA256 of the raw request body as hex&gt;</code> (also <code>X-Hub-Signature-256</code> or <code>X-Pghl-Hmac</code>).
        </p>
        <div className="row" style={{ gap: 6 }}>
          <button className="btn small secondary" onClick={() => act(() => api.post(`/api/inbound-webhooks/${workflowId}/secret`, {}), 'Secret generated').then((r) => r && (setSecret(r.secret), cfg.setData(r)))}>
            {c.signature.enabled ? 'Generate new secret' : 'Require signature'}
          </button>
          {c.signature.enabled && (
            <button className="btn small ghost" onClick={() => act(() => api.post(`/api/inbound-webhooks/${workflowId}/secret`, { enabled: false }), 'Signature disabled').then((r) => r && (setSecret(''), cfg.setData(r)))}>
              Disable signature
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
