import type { App } from '../core/app.js';
import { lookup } from '../core/template.js';
import { connectorFetch } from './connectors.js';
import type { ActionOutcome } from './workflow-engine.js';
import { assign, preview, requireText, rowsOf, text, type ActionDef, type FieldDef } from './wfx-kit.js';

/**
 * Workflow step "HTTP-Anfrage": any method, headers, JSON/form/text body, Bearer/Basic/API-key auth, retries with
 * backoff on 429/5xx/network errors, and a response mapping that puts values of the answer into variables or contact
 * fields. All requests go through safeFetch (no internal network targets, timeouts, size limit) – tests swap it via
 * `app.services.connectorFetch`.
 */

export const MAX_RETRIES = 5;
const SENSITIVE_HEADER = /^(authorization|proxy-authorization|cookie|x-api-key|api-key|x-auth-token|x-access-token|apikey)$/i;

/** The pause before retry number `attempt` (1-based): 1 s, 2 s, 4 s … plus up to 25 % jitter, or the server's Retry-After (max 30 s). */
export function backoffMs(attempt: number, retryAfter?: string | string[] | undefined, rnd: () => number = Math.random): number {
  const ra = Array.isArray(retryAfter) ? retryAfter[0] : retryAfter;
  if (ra) {
    const secs = Number(ra);
    if (Number.isFinite(secs)) return Math.min(30_000, Math.max(0, secs * 1000));
    const at = Date.parse(ra);
    if (!Number.isNaN(at)) return Math.min(30_000, Math.max(0, at - Date.now()));
  }
  const base = Math.min(16_000, 1000 * 2 ** (attempt - 1));
  return Math.round(base + base * 0.25 * rnd());
}

const RETRYABLE = new Set([408, 425, 429, 500, 502, 503, 504]);

export function httpActions(app: App): ActionDef[] {
  const sleep: (ms: number) => Promise<void> = (ms) => (app.services.wfxSleep ? app.services.wfxSleep(ms) : new Promise((r) => setTimeout(r, ms)));
  const TARGET: FieldDef = { key: 'to', label: "Save to", type: 'target', default: 'var.' };

  const def: ActionDef = {
    meta: {
      type: 'http_request',
      label: "HTTP request (webhook with response)",
      category: 'integration',
      icon: 'webhook',
      summary: 'Call a URL with custom headers and a request body, retry failures, and map the response to fields.',
      doc: 'Set the method, URL, headers, body (JSON, form, or text), and authentication (Bearer, Basic, or API-key header). Placeholders are supported. Retry failures (429, 5xx, or dropped connections) up to five times with exponential backoff; the server’s Retry-After value is honored. The response is available as {{var.response.data.…}} (the variable name is configurable). Map individual values directly to variables or contact fields using paths such as data.items.0.id, $status, $text, or $headers.name. Requests to internal network targets are blocked. Store credentials in Apps → Direct connections; secret headers are redacted from logs and exports.',
      keywords: 'http request api webhook rest post get response antwort retry',
      fields: [
        { key: 'method', label: "Method", type: 'select', options: [['GET', 'GET'], ['POST', 'POST'], ['PUT', 'PUT'], ['PATCH', 'PATCH'], ['DELETE', 'DELETE']], default: 'POST' },
        { key: 'url', label: 'URL', type: 'text', placeholder: 'https://api.example.com/leads', required: true },
        { key: 'query', label: 'Query parameters', type: 'rows', addLabel: '+ Parameter', rows: [{ key: 'name', label: 'Name', type: 'text' }, { key: 'value', label: "Value", type: 'text' }] },
        { key: 'headers', label: 'Header', type: 'rows', addLabel: '+ Header', rows: [{ key: 'name', label: 'Name', type: 'text' }, { key: 'value', label: "Value", type: 'text' }] },
        { key: 'auth', label: 'Authentication', type: 'select', options: [['none', 'None'], ['bearer', 'Bearer token'], ['basic', 'Username and password (Basic)'], ['header', 'API key in header']], default: 'none' },
        { key: 'auth_user', label: 'Username / header name', type: 'text', showIf: { field: 'auth', in: ['basic', 'header'] } },
        { key: 'auth_secret', label: 'Token / password / key', type: 'text', showIf: { field: 'auth', in: ['bearer', 'basic', 'header'] } },
        { key: 'body_type', label: 'Body', type: 'select', options: [['none', 'No body'], ['json', 'JSON'], ['form', 'Form (key=value)'], ['text', 'Text']], default: 'json' },
        { key: 'body', label: 'Body content', type: 'code', default: '{"email": "{{contact.email}}", "name": "{{contact.name}}"}', showIf: { field: 'body_type', in: ['json', 'form', 'text'] } },
        { key: 'retries', label: 'Retries on failure', type: 'number', default: 2, help: '0 to 5' },
        { key: 'timeout_s', label: 'Timeout per attempt (seconds)', type: 'number', default: 15 },
        { key: 'fail_on_error', label: 'Treat error status (4xx/5xx) as a failed step', type: 'bool', default: true },
        { key: 'response_var', label: 'Save response as variable', type: 'text', default: 'response', help: 'Leave blank to skip saving.' },
        { key: 'map', label: 'Map response values', type: 'rows', addLabel: "+ Value", rows: [{ key: 'path', label: 'Response path', type: 'text', placeholder: 'data.id  ·  $status' }, TARGET] },
      ],
      provides: ['var.response'],
      sample: { method: 'POST', url: 'https://api.example.com/leads', body_type: 'json', body: '{"email":"{{contact.email}}"}', retries: 2, map: [{ path: 'id', to: 'custom.crm_id' }] },
    },
    run: async (run, step, vars) => {
      const method = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(String(step.method)) ? String(step.method) : 'POST';
      const rawUrl = requireText(text(step.url, vars), 'URL');
      let url: URL;
      try {
        url = new URL(rawUrl);
      } catch {
        throw new Error("The URL is invalid");
      }
      if (!/^https?:$/.test(url.protocol)) throw new Error("Only http(s) addresses");
      for (const q of rowsOf<{ name: string; value: string }>(step.query, ['name'], 30)) url.searchParams.append(text(q.name, vars), text(q.value, vars));
      const headers: Record<string, string> = {};
      for (const h of rowsOf<{ name: string; value: string }>(step.headers, ['name'], 30)) {
        const n = text(h.name, vars).trim();
        if (/^[\w-]{1,60}$/.test(n)) headers[n.toLowerCase()] = text(h.value, vars).replace(/[\r\n]+/g, ' ');
      }
      const secret = text(step.auth_secret, vars);
      if (step.auth === 'bearer' && secret) headers.authorization = `Bearer ${secret}`;
      else if (step.auth === 'basic') headers.authorization = `Basic ${Buffer.from(`${text(step.auth_user, vars)}:${secret}`).toString('base64')}`;
      else if (step.auth === 'header' && secret && /^[\w-]{1,60}$/.test(text(step.auth_user, vars))) headers[text(step.auth_user, vars).toLowerCase()] = secret;
      let body: string | undefined;
      const bt = String(step.body_type ?? 'json');
      if (method !== 'GET' && bt !== 'none') {
        const rendered = text(step.body, vars);
        if (bt === 'json') {
          try {
            JSON.parse(rendered);
          } catch {
            throw new Error("The body is not valid JSON (after filling in the placeholders)");
          }
          headers['content-type'] ??= 'application/json';
        } else if (bt === 'form') {
          headers['content-type'] ??= 'application/x-www-form-urlencoded';
        } else headers['content-type'] ??= 'text/plain; charset=utf-8';
        body = bt === 'form' ? new URLSearchParams(rendered.split(/\r?\n|&/).filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2) as [string, string])).toString() : rendered;
        if (body.length > 1_000_000) throw new Error("Body too large (over 1 MB)");
      }
      const retries = Math.min(MAX_RETRIES, Math.max(0, Math.floor(Number(step.retries ?? 2))));
      const timeoutMs = Math.min(30_000, Math.max(1000, (Number(step.timeout_s) || 15) * 1000));
      const fetcher = connectorFetch(app);
      let res: { status: number; ok: boolean; headers: Record<string, any>; text: () => Promise<string> } | null = null;
      let lastError = '';
      let attempts = 0;
      for (let attempt = 0; attempt <= retries; attempt++) {
        attempts++;
        try {
          res = await fetcher(url.toString(), { method, headers, body, timeoutMs, maxBytes: 1024 * 1024 });
          if (!RETRYABLE.has(res.status) || attempt === retries) break;
          lastError = `HTTP ${res.status}`;
          await sleep(backoffMs(attempt + 1, res.headers['retry-after'], app.services.wfxRandom));
        } catch (e) {
          res = null;
          lastError = (e as Error).message;
          // a refused target (internal network) will not get better
          if (/interne|gesperrt|Ungültige URL|Nur http|internal network|blocked|invalid URL|only http/i.test(lastError) || attempt === retries) break;
          await sleep(backoffMs(attempt + 1, undefined, app.services.wfxRandom));
        }
      }
      if (!res) throw new Error(`${method} ${url.origin}${url.pathname}: ${lastError} (${attempts} attempt${attempts === 1 ? '' : 's'})`);
      const raw = await res.text();
      let data: unknown = raw;
      const ct = String(res.headers['content-type'] ?? '');
      if (/json/i.test(ct) || /^\s*[[{]/.test(raw)) {
        try {
          data = JSON.parse(raw);
        } catch {
          data = raw;
        }
      }
      const safeHeaders = Object.fromEntries(Object.entries(res.headers).filter(([k]) => !/^(set-cookie|authorization)$/i.test(k)).slice(0, 30).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : String(v ?? '')]));
      const response = { status: res.status, ok: res.ok, data, headers: safeHeaders };
      const out: ActionOutcome = { result: '', output: { status: res.status, data: typeof data === 'string' ? data.slice(0, 800) : data } };
      const rv = String(step.response_var ?? 'response').trim();
      if (rv && /^[A-Za-z_]\w{0,40}$/.test(rv)) out.vars = { [rv]: typeof data === 'string' && data.length > 20_000 ? { ...response, data: data.slice(0, 20_000), truncated: true } : response };
      const mapped: string[] = [];
      const missing: string[] = [];
      for (const m of rowsOf<{ path: string; to: string }>(step.map, ['path'], 30)) {
        const p = String(m.path).trim();
        let v: unknown;
        if (p === '$status') v = res.status;
        else if (p === '$text' || p === '$body') v = raw.slice(0, 10_000);
        else if (p.startsWith('$headers.')) v = safeHeaders[p.slice(9).toLowerCase()];
        else v = lookup(data, p.replace(/^\$\.?/, ''));
        if (v === undefined || v === null) missing.push(p);
        else {
          assign(out, m.to, typeof v === 'object' ? v : v);
          mapped.push(p);
        }
      }
      const retried = attempts > 1 ? ` after ${attempts} attempts` : '';
      out.result = `${method} ${url.host}${url.pathname} → ${res.status}${retried}${mapped.length ? ` · mapped: ${mapped.join(', ')}` : ''}${missing.length ? ` · not found: ${missing.join(', ')}` : ''}`;
      if (!res.ok && step.fail_on_error !== false) throw new Error(`${method} ${url.host}${url.pathname} → HTTP ${res.status}${retried}: ${preview(raw.replace(/\s+/g, ' '), 120)}`);
      return out;
    },
  };
  return [def];
}

/** The settings of an `http_request` step without the secrets (for export and sharing). */
export function stripHttpSecrets(step: Record<string, any>): Record<string, any> {
  if (step.type !== 'http_request') return step;
  const out = { ...step };
  if (out.auth_secret) out.auth_secret = '';
  if (Array.isArray(out.headers)) out.headers = out.headers.map((h: any) => (h && SENSITIVE_HEADER.test(String(h.name ?? '').trim()) ? { ...h, value: '' } : h));
  return out;
}
