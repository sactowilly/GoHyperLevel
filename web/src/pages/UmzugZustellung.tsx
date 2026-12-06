import { useState } from 'react';
import { api, dt } from '../api';
import { Badge, CodeBox, Empty, Field, Input, Modal, Select, Spinner, act, confirmAsk, navigate, useLoad } from '../ui';
import { DOMAIN_STATUS } from './umzug-format';
import './umzug.css';

/**
 * Check email delivery: enter a domain → check SPF, DKIM, DMARC, and MX records in DNS → copy missing records
 * with setup steps → check again. Campaign send dialogs use the same results for warnings.
 */

interface DnsRec {
  type: string;
  host: string;
  fqdn: string;
  value: string;
  priority?: number;
  note?: string;
}
interface CheckFull {
  key: string;
  label: string;
  status: string;
  summary: string;
  found: string[];
  problems: string[];
  steps: string[];
  records: DnsRec[];
  optional?: boolean;
}
interface DomainBrief {
  id: string;
  domain: string;
  provider: string;
  provider_label: string;
  selector: string;
  status: string;
  checked_at: string | null;
  summary: string;
  checks: { key: string; label: string; status: string; summary: string; optional: boolean }[];
}
interface DomainFull extends DomainBrief {
  result: { checked_at: string; summary: string; checks: CheckFull[]; notes: string[] } | null;
}
interface Overview {
  domains: DomainBrief[];
  sender: { from_email: string; domain: string | null; provider: string; provider_label: string; active: boolean; added: boolean; configured_provider: string };
  providers: { key: string; label: string; configured: boolean }[];
  smtp_hint: string | null;
  rules: { label: string; key: string }[];
}

const statusBadge = (s: string) => {
  const [text, tone] = DOMAIN_STATUS[s] ?? [s, 'gray' as const];
  return <Badge tone={tone}>{text}</Badge>;
};

function Records({ records }: { records: DnsRec[] }) {
  return (
    <div className="um-recs" data-tour="dl-records">
      {records.map((r, i) => (
        <div key={i} className="um-rec">
          <div className="um-rec-type">
            <Badge tone="blue">{r.type}</Badge>
            {r.priority !== undefined && <span className="muted small">Priority {r.priority}</span>}
          </div>
          <div className="um-rec-f">
            <span className="muted small">Name / Host</span>
            <CodeBox text={r.host} />
          </div>
          <div className="um-rec-f wide">
            <span className="muted small">Value</span>
            <CodeBox text={r.value} />
          </div>
          <div className="muted small um-rec-note">
            Full name: {r.fqdn}
            {r.note ? ` · ${r.note}` : ''}
          </div>
        </div>
      ))}
    </div>
  );
}

function CheckView({ c }: { c: CheckFull }) {
  const todo = c.status !== 'ok';
  return (
    <div className={`um-check ${c.status}`}>
      <div className="um-check-head">
        <strong>{c.label}</strong> {statusBadge(c.status)}
        {c.optional && <span className="muted small">Recommended</span>}
      </div>
      <p>{c.summary}</p>
      {c.problems.filter((p) => p !== c.summary).length > 0 && (
        <ul className="um-problems">
          {c.problems.filter((p) => p !== c.summary).map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {todo && c.steps.length > 0 && (
        <>
          <h4>How to fix this</h4>
          <ol className="um-steps-list">
            {c.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </>
      )}
      {c.records.length > 0 && (todo ? <Records records={c.records} /> : <details><summary>Show records</summary><Records records={c.records} /></details>)}
      {c.found.length > 0 && (
        <details className="um-found">
          <summary>Records found in DNS</summary>
          <ul>
            {c.found.map((f) => (
              <li key={f}>
                <code>{f}</code>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function SetupModal({ d, providers, onClose, onSaved }: { d: DomainBrief; providers: Overview['providers']; onClose: () => void; onSaved: () => void }) {
  const [provider, setProvider] = useState(d.provider);
  const [selector, setSelector] = useState(d.selector);
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title={`Provider for ${d.domain}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await act(() => api.patch(`/api/mail-domains/${d.id}`, { provider, selector }), "Saved");
              setBusy(false);
              if (r) onSaved();
            }}
          >
            Save and check again
          </button>
        </>
      }
    >
      <p className="muted small">The provider determines which DKIM record and SPF include to check. “Automatic” uses the provider configured in Settings → Email & SMS.</p>
      <Field label="Sending provider">
        <Select value={provider} onChange={setProvider} placeholder="Automatic" options={providers.map((p) => [p.key, p.configured ? `${p.label} (eingerichtet)` : p.label] as [string, string])} />
      </Field>
      <Field label="DKIM selector (optional)" hint="Only needed if your provider assigned a custom selector, such as “s1” or “mail”. It appears before “._domainkey” in the provider’s DKIM instructions.">
        <Input value={selector} onChange={setSelector} maxLength={80} placeholder="e.g. s1" />
      </Field>
    </Modal>
  );
}

function DomainCard({ d, providers, onChanged }: { d: DomainBrief; providers: Overview['providers']; onChanged: () => void }) {
  const [open, setOpen] = useState(d.status === 'warn' || d.status === 'fail');
  const [full, setFull] = useState<DomainFull | null>(null);
  const [busy, setBusy] = useState('');
  const [setup, setSetup] = useState(false);
  const detail = useLoad(async () => {
    if (!open) return null;
    const r = await api.get<DomainFull>(`/api/mail-domains/${d.id}`);
    setFull(r);
    return r;
  }, [open, d.id, d.checked_at]);
  const shown = full ?? detail.data ?? null;
  const check = async () => {
    setBusy('check');
    const r = await act(() => api.post<DomainFull>(`/api/mail-domains/${d.id}/check`), "Checked");
    setBusy('');
    if (r) {
      setFull(r);
      setOpen(true);
      onChanged();
    }
  };
  const remove = async () => {
    if (!confirmAsk(`Remove ${d.domain} from the list? This will not change DNS.`)) return;
    if (await act(() => api.del(`/api/mail-domains/${d.id}`))) onChanged();
  };
  const result = shown?.result;
  return (
    <div className="card um-domain" data-tour="dl-domain">
      <div className="um-domain-head">
        <div>
          <h3>
            {d.domain} {statusBadge(d.status)}
          </h3>
          <div className="muted small">
            {d.provider_label || 'Provider: automatic'}
            {d.selector ? ` · Selector ${d.selector}` : ''}
            {d.checked_at ? ` · checked ${dt(d.checked_at)}` : ''}
          </div>
        </div>
        <div className="um-actions">
          <button className="btn" disabled={!!busy} onClick={() => void check()} data-tour="dl-recheck">
            {busy === 'check' ? "Checking …" : d.checked_at ? "Check again" : 'Check now'}
          </button>
          <button className="btn secondary" onClick={() => setSetup(true)}>
            Provider
          </button>
          <button className="btn ghost" onClick={() => void remove()}>
            Remove
          </button>
        </div>
      </div>
      {d.checks.length > 0 && (
        <div className="um-pills" data-tour="dl-badges">
          {d.checks.map((c) => (
            <span key={c.key} className={`um-pill ${c.status}`} title={c.summary}>
              {c.label}: {(DOMAIN_STATUS[c.status] ?? [c.status])[0]}
            </span>
          ))}
        </div>
      )}
      <p className="um-summary">{d.summary}</p>
      {d.checked_at && (
        <button className="btn small ghost um-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? 'Hide details' : 'Show details and setup steps'}
        </button>
      )}
      {open && detail.loading && !shown && <Spinner />}
      {open && result && (
        <div className="um-checks">
          {result.checks.map((c) => (
            <CheckView key={c.key} c={c} />
          ))}
          {result.notes.length > 0 && (
            <ul className="muted small">
              {result.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {setup && (
        <SetupModal
          d={d}
          providers={providers}
          onClose={() => setSetup(false)}
          onSaved={() => {
            setSetup(false);
            setFull(null);
            onChanged();
            void act(() => api.post(`/api/mail-domains/${d.id}/check`)).then(() => onChanged());
          }}
        />
      )}
    </div>
  );
}

export function UmzugZustellung({ embedded }: { embedded?: boolean }) {
  const ov = useLoad(() => api.get<Overview>('/api/mail-domains'), []);
  const [domain, setDomain] = useState('');
  const [provider, setProvider] = useState('');
  const [selector, setSelector] = useState('');
  const [busy, setBusy] = useState(false);
  const o = ov.data;
  if (ov.error) return <div className="card um-err">{ov.error}</div>;
  if (!o) return <Spinner />;

  const add = async (name: string, prov = '', sel = '') => {
    setBusy(true);
    const r = await act(async () => {
      const row = await api.post<DomainBrief>('/api/mail-domains', { domain: name, provider: prov, selector: sel });
      return api.post(`/api/mail-domains/${row.id}/check`);
    }, 'Domain checked');
    setBusy(false);
    if (r) {
      setDomain('');
      setSelector('');
      void ov.reload();
    }
  };
  const s = o.sender;

  return (
    <div className="um-page" data-tour="dl-page">
      {!embedded && <h1>Check email delivery</h1>}
      <p className="muted um-intro">
        Gmail, Yahoo, and other providers may filter messages when a sending domain is not configured correctly. Check your domain’s SPF, DKIM, DMARC, and MX records here, and copy any missing records.
      </p>

      <div className="card" data-tour="dl-sender">
        <h3>Your sender</h3>
        {s.domain ? (
          <p>
            Messages are sent from <strong>{s.from_email}</strong> through <strong>{s.provider_label}</strong>.
            {!s.active && <span className="muted"> Sending is in “Test mode”; no messages are being sent yet.</span>}
          </p>
        ) : (
          <p>
            No sender address is configured yet.{' '}
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                navigate('settings/messaging');
              }}
            >
              Settings → Email & SMS
            </a>
          </p>
        )}
        {s.domain && !s.added && (
          <button className="btn" disabled={busy} onClick={() => void add(s.domain!, '', '')} data-tour="dl-check-sender">
            {busy ? "Checking …" : `Check ${s.domain} now`}
          </button>
        )}
      </div>

      {o.domains.length === 0 && !s.domain && <Empty>No domains listed yet. Enter the domain you send email from below.</Empty>}
      {o.domains.map((d) => (
        <DomainCard key={d.id} d={d} providers={o.providers} onChanged={() => void ov.reload()} />
      ))}

      <div className="card" data-tour="dl-add">
        <h3>Check another domain</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (domain.trim() && !busy) void add(domain.trim(), provider, selector);
          }}
        >
          <div className="grid2">
            <Field label="Domain" hint="Enter the part after @, for example mycompany.com">
              <Input value={domain} onChange={setDomain} placeholder="meinefirma.de" autoComplete="off" spellCheck={false} />
            </Field>
            <Field label="Sending provider">
              <Select value={provider} onChange={setProvider} placeholder="Automatic" options={o.providers.map((p) => [p.key, p.configured ? `${p.label} (eingerichtet)` : p.label] as [string, string])} />
            </Field>
          </div>
          <Field label="DKIM selector (optional)" hint="Only if your provider assigned a custom one.">
            <Input value={selector} onChange={setSelector} maxLength={80} placeholder="e.g. s1" />
          </Field>
          <button className="btn" type="submit" disabled={!domain.trim() || busy}>
            {busy ? "Checking …" : 'Add and check'}
          </button>
        </form>
      </div>

      <div className="card" data-tour="dl-rules">
        <h3>Requirements from major email providers</h3>
        <ul className="um-rules">
          {o.rules.map((r) => (
            <li key={r.key}>{r.label}</li>
          ))}
        </ul>
        {o.smtp_hint && <p className="muted small">Your SMTP server looks like {o.smtp_hint}; the setup steps take that into account.</p>}
      </div>
    </div>
  );
}
