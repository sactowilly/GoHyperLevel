import type { ReactNode } from 'react';
import { Link } from '../ui';
import './safety.css';

/**
 * The plugin safety UI: static checks, self-tests, review, second opinion, signature, model, and reasoning effort; the notice for a model that is too weak for the Workshop; the signature
 * notice of an imported bundle and the small "Pro" mark. All facts come from the server; nothing is decided here.
 */

export interface VersionBadgesData {
  static: boolean;
  tests: boolean | null;
  tests_detail: string;
  review: { verdict: 'pass' | 'warn' | 'fail'; model: string } | null;
  second_opinion: { verdict: 'pass' | 'warn' | 'fail'; model: string } | null;
  signature: { state: string; label: string; gohigh: boolean } | null;
  model: string;
  effort: string;
  effort_note: string;
}
export interface DiffData {
  from: string;
  to: string;
  summary: string[];
}
export interface ModelGateData {
  enabled: boolean;
  ok: boolean;
  model: string;
  matched: string;
  message: string;
  link: string;
  via: string;
  stage1_normal: boolean;
  plan_model: string;
  plan_ok: boolean;
  families: { id: string; label: string; on: boolean }[];
  review: { model: string; ok: boolean; differs: boolean };
  effort: { requested: string; applied: string | null; label: string; note: string };
}
export interface SignatureData {
  state: 'signed' | 'untrusted' | 'invalid' | 'unsigned';
  key_id: string;
  label: string;
  gohigh: boolean;
  warning: string;
}

const VERDICT: Record<string, string> = { pass: 'Passed', warn: 'Warnings', fail: 'Failed' };
const tone = (v: string) => (v === 'pass' ? 'ok' : v === 'warn' ? 'warn' : 'bad');

export function Chip({ kind = '', title, children }: { kind?: 'ok' | 'warn' | 'bad' | 'muted' | ''; title?: string; children: ReactNode }) {
  return (
    <span className={`wk-chip ${kind}`} title={title}>
      {children}
    </span>
  );
}

export const ProMark = () => (
  <span className="wk-pro" title="Pro feature (license required)">
    Pro
  </span>
);

/** static ✓ · Tests ✓ · Prüfung bestanden · Zweitmeinung … · von HyperLevel signiert · Modell · Denkstufe */
export function VersionBadges({ b }: { b?: VersionBadgesData }) {
  if (!b) return null;
  return (
    <div className="wk-vbadges" data-tour="wk-version-badges">
      <Chip kind={b.static ? 'ok' : 'bad'} title="Static checks: forbidden access, external addresses, and permissions">
        {b.static ? '✓' : '✗'} Static checks
      </Chip>
      <Chip kind={b.tests === null ? 'muted' : b.tests ? 'ok' : 'bad'} title={b.tests_detail || 'Automatic sandbox self-test'}>
        {b.tests === null ? '–' : b.tests ? '✓' : '✗'} Tests
      </Chip>
      <Chip kind={b.review ? tone(b.review.verdict) : 'muted'} title={b.review ? `Security review by ${b.review.model}` : 'Not reviewed yet (required before publishing)'}>
        {b.review ? (b.review.verdict === 'pass' ? '✓' : b.review.verdict === 'warn' ? '!' : '✗') : '–'} Check{b.review ? ` ${VERDICT[b.review.verdict]}` : ''}
      </Chip>
      {b.second_opinion && (
        <Chip kind={tone(b.second_opinion.verdict)} title={`Second opinion by ${b.second_opinion.model}`}>
          {b.second_opinion.verdict === 'pass' ? '✓' : b.second_opinion.verdict === 'warn' ? '!' : '✗'} Second opinion: {VERDICT[b.second_opinion.verdict]}
        </Chip>
      )}
      {b.signature && (
        <Chip kind={b.signature.state === 'signed' ? 'ok' : b.signature.state === 'invalid' ? 'bad' : 'warn'} title={b.signature.label || undefined}>
          {b.signature.state === 'signed' ? (b.signature.gohigh ? '✓ Signed by HyperLevel' : `✓ Signed (${b.signature.label || 'known key'})`) : 'Unverified'}
        </Chip>
      )}
      {b.model && (
        <Chip title={b.effort_note || undefined}>
          {b.model}
          {b.effort ? ` · Reasoning effort: ${b.effort}` : ''}
        </Chip>
      )}
    </div>
  );
}

export function DiffList({ d }: { d?: DiffData | null }) {
  if (!d?.summary?.length) return null;
  return (
    <ul className="wk-diff" aria-label={`Changes from ${d.from} to ${d.to}`}>
      {d.summary.map((s) => (
        <li key={s}>{s}</li>
      ))}
    </ul>
  );
}

/** The model used by the Workshop and, when it is too weak, the refusal message with a settings link. */
export function ModelGateNotice({ gate, compact }: { gate?: ModelGateData; compact?: boolean }) {
  if (!gate) return null;
  if (gate.ok) {
    return compact ? null : (
      <p className="wk-ai" data-tour="wk-model">
        Model: {gate.model}
        {gate.matched && gate.enabled ? ` (${gate.matched})` : ''} · Reasoning effort: {gate.effort.label || 'not sent'}
        {gate.effort.note ? ` – ${gate.effort.note}` : ''}
      </p>
    );
  }
  // The server message ends with the path of the settings page in brackets; here it is a button instead.
  const text = gate.message.replace(/\s*\(\/app\/[^)]*\)/, '');
  return (
    <div className="card wk-gate" role="alert" data-tour="wk-model">
      <strong>{text}</strong>
      <div className="actions">
        <Link to={gate.link.replace(/^\/app\//, '')} className="btn secondary small">
          Go to AI providers
        </Link>
      </div>
      {gate.stage1_normal && <p className="muted small" style={{ margin: '6px 0 0' }}>You can still plan and build integrations (level 1, no code).</p>}
    </div>
  );
}

/** Model and reasoning effort for a build or version, with a note when the effort was lowered. */
export function AiLine({ ai }: { ai?: { model?: string; label?: string; note?: string } | null }) {
  if (!ai?.model) return null;
  return (
    <p className="wk-ai">
      AI: {ai.model}
      {ai.label ? ` · Reasoning effort: ${ai.label}` : ''}
      {ai.note ? ` (${ai.note})` : ''}
    </p>
  );
}

/** Signature status of an imported bundle: signed, unknown signer, invalid, or unsigned. */
export function SignatureNotice({ sig, proRequired }: { sig?: SignatureData; proRequired?: boolean }) {
  if (!sig) return null;
  const good = sig.state === 'signed';
  return (
    <div className={`wk-sig ${good ? 'good' : sig.state === 'invalid' ? 'bad' : 'warn'}`} role={good ? 'status' : 'alert'} data-tour="wk-signature">
      {good ? (
        <>
          <strong>{sig.gohigh ? '✓ Signed by HyperLevel' : `✓ Signed by ${sig.label || sig.key_id}`}</strong>
          <div className="muted small">The signature matches the contents.{sig.gohigh ? ' Installing signed plugins is a Pro feature.' : ''}{proRequired ? ' A Pro license is required but not available here.' : ''}</div>
        </>
      ) : (
        <>
          <strong>{sig.state === 'invalid' ? "Invalid signature" : 'Unverified'}</strong>
          <div className="small">{sig.warning}</div>
        </>
      )}
    </div>
  );
}
