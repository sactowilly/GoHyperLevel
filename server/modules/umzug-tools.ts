import type { Module } from '../core/app.js';
import { HttpError } from '../core/http.js';
import { SOURCE_KEYS, SOURCE_LABELS, PART_KEYS } from '../services/umzug-core.js';
import type { Tool } from './mcp.js';

/**
 * MCP tools of the Umzug assistant and the deliverability wizard (HyperLevel Agent, Claude, ChatGPT, Codex). Thin relays
 * onto the REST routes (modules/umzug.ts, umzug-mailcheck.ts), so the key's sub-account, member rights and the audit
 * log apply. Credentials are never accepted here; enter them in the app (Settings → Migration).
 */

const LOC = { location_id: { type: 'string', description: 'Target sub-account/project ID (from ghl_list_projects); imports are sent here' } };
const obj = (props: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
const RO = { readOnlyHint: true, openWorldHint: true };
const W = { readOnlyHint: false, destructiveHint: false, openWorldHint: true };
/** Straight from the registry (services/umzug-core.ts): a new source shows up here without an edit. */
const SOURCES: string[] = [...SOURCE_KEYS];
const SOURCE_NAMES = SOURCE_KEYS.map((k) => SOURCE_LABELS[k]).join(', ');
const link = (path: string) => `/app/${path}`;

type Caller = Parameters<Tool['run']>[0];
/** Agency callers name the sub-account; a key bound to one sub-account may only name its own. */
function loc(call: Caller, a: Record<string, any>): string | undefined {
  if (call.agency) {
    if (!a.location_id) throw new HttpError(400, "location_id is missing (from ghl_list_projects)");
    return String(a.location_id);
  }
  if (a.location_id && a.location_id !== call.locationId) throw new HttpError(403, "This key only applies to one sub-account");
  return undefined;
}

const SHAPE =
  `source = ${SOURCE_KEYS.slice(0, -1).join(', ')} or ${SOURCE_KEYS[SOURCE_KEYS.length - 1]}. Connect the source API first in the app under Settings → Migration (this tool does not accept credentials), or use uploaded export files (file_ids). parts selects what to import (default: everything the source supports).`;

const jobBrief = (j: any) => ({
  id: j.id,
  source: j.source_label ?? j.source,
  kind: j.kind === 'dry_run' ? 'Dry run' : 'Import',
  status: j.status,
  percent: j.percent,
  current_step: j.step_label,
  processed: j.processed,
  total: j.total,
  steps: (j.steps ?? []).map((s: any) => `${s.done ? '✓' : '·'} ${s.label}`),
  report: (j.report ?? []).map((l: any) => `${l.label}: ${l.created} created, ${l.updated} updated${l.skipped ? `, ${l.skipped} skipped` : ''}${l.failed ? `, ${l.failed} failed` : ''}`),
  warnings: (j.warnings ?? []).slice(0, 15),
  warnings_total: (j.warnings ?? []).length,
  notes: (j.notes ?? []).slice(0, 8),
  error: j.error ?? undefined,
  undone: !!j.undone_at,
  created_at: j.created_at,
  finished_at: j.finished_at,
  link: link('settings/umzug'),
});

export const UMZUG_TOOLS: Tool[] = [
  {
    name: 'ghl_umzug_sources',
    title: 'Migration: sources and status',
    description: `Migration to HyperLevel: lists available sources (${SOURCE_NAMES}), what can and cannot be imported, whether the API is connected to the target sub-account, uploaded export files, and recent migrations. Start here when someone wants to switch from another tool. They enter credentials in the app (Settings → Migration; the response includes a link). Never ask for API keys in chat.`,
    inputSchema: obj({ ...LOC }, []),
    annotations: RO,
    run: async (call, a) => {
      const r = await call.api('GET', '/api/umzug', { location: loc(call, a) });
      return {
        sources: (r.sources as any[]).map((s) => ({ key: s.key, label: s.label, connected: !!r.connections?.[s.key]?.connected, account: r.connections?.[s.key]?.label, parts: s.parts.map((p: any) => ({ key: p.key, label: p.label, default: p.on !== false, note: p.note })), does_not_move: s.limits, export_files: s.exports.map((e: any) => ({ kind: e.key, label: e.label, how: e.describe })), how_to_connect: s.howto })),
        uploaded_files: (r.files as any[]).map((f) => ({ id: f.id, name: f.name, kind: f.kind, rows: f.rows, source: f.source })),
        recent: (r.jobs as any[]).map(jobBrief),
        link: link('settings/umzug'),
      };
    },
  },
  {
    name: 'ghl_umzug_preview',
    title: 'Migration: preview counts and field mapping',
    description: `Previews a migration without writing any data: counts contacts, lists/tags, deals, courses, and other source records; shows what was already imported, how fields map (unknown fields become new custom fields), and any warnings. ${SHAPE}`,
    inputSchema: obj(
      {
        ...LOC,
        source: { type: 'string', enum: SOURCES },
        parts: { type: 'array', items: { type: 'string' }, description: PART_KEYS.join(', ') },
        file_ids: { type: 'array', items: { type: 'string' }, description: 'IDs of uploaded export files (from ghl_umzug_sources) instead of an API connection' },
        mapping: { type: 'object', description: 'Custom mapping: source field → contact field (first_name, last_name, email, phone, company, address, city, postal_code, country, website, date_of_birth, source), custom:<key>, new:<type>:<label>, tag, note, or empty to skip' },
      },
      ['source'],
    ),
    annotations: RO,
    run: async (call, a) => {
      const r = await call.api('POST', '/api/umzug/preview', { location: loc(call, a), body: { source: a.source, parts: a.parts, file_ids: a.file_ids, mapping: a.mapping } });
      const mapped = Object.entries(r.mapping as Record<string, string>);
      return {
        source: r.label,
        from: r.origin === 'file' ? 'Export file' : 'API connection',
        parts: r.parts,
        counts: (r.counts as any[]).map((c) => `${c.label}: ${c.total ?? 'unbekannt'}${c.error ? ` (${c.error})` : ''}`),
        already_imported: r.existing,
        field_mapping: mapped.slice(0, 60).map(([ref, target]) => `${(r.fields as any[]).find((f) => f.ref === ref)?.label ?? ref} → ${target || 'skip'}`),
        new_custom_fields: mapped.filter(([, t]) => t.startsWith('new:')).length,
        warnings: r.warnings,
        next: 'Run a dry run with ghl_umzug_start (dry_run: true), then start the import. You can adjust mappings in the app.',
        link: link('settings/umzug'),
      };
    },
  },
  {
    name: 'ghl_umzug_start',
    title: 'Start migration (dry run or import)',
    description: `Starts a migration as a background job. With dry_run: true, it reads the source without writing data, counts new and updated records, and collects warnings; otherwise it imports the data. You can run it more than once: later runs update records instead of duplicating them. Existing contacts (matching email/phone) are merged (merge: fill = fill empty fields only; overwrite = replace values). Unsubscribes and bounces are marked “Do not disturb.” Automations and sequences are imported as drafts for review. Pause, resume, or undo the job in the app. Check progress with ghl_umzug_status. Run a dry run first; start the import only after confirming with the user. ${SHAPE}`,
    inputSchema: obj(
      {
        ...LOC,
        source: { type: 'string', enum: SOURCES },
        parts: { type: 'array', items: { type: 'string' } },
        file_ids: { type: 'array', items: { type: 'string' } },
        dry_run: { type: 'boolean', description: 'true = run a dry run without writing data' },
        mapping: { type: 'object', description: 'Same as ghl_umzug_preview; omit to use automatic mapping' },
        options: { type: 'object', properties: { merge: { type: 'string', enum: ['fill', 'overwrite'] }, tag: { type: 'string', description: 'Additional tag to apply to all imported contacts' }, keep_files: { type: 'boolean' } } },
      },
      ['source'],
    ),
    annotations: W,
    klassFor: (a) => (a.dry_run ? 'read' : 'write'),
    run: async (call, a) => {
      const j = await call.api('POST', a.dry_run ? '/api/umzug/dry-run' : '/api/umzug/jobs', { location: loc(call, a), body: { source: a.source, parts: a.parts, file_ids: a.file_ids, mapping: a.mapping, options: a.options } });
      return { started: jobBrief(j), next: 'Check progress with ghl_umzug_status and the job_id.' };
    },
    // As an MCP task: start and wait until the job is no longer running (up to 2 hours), then the report (modules/mcp.ts).
    task: async (call, a) => {
      const l = loc(call, a);
      let j = await call.api('POST', a.dry_run ? '/api/umzug/dry-run' : '/api/umzug/jobs', { location: l, body: { source: a.source, parts: a.parts, file_ids: a.file_ids, mapping: a.mapping, options: a.options } });
      const until = Date.now() + 2 * 3600_000;
      while (['running', 'undoing', 'queued'].includes(j.status) && Date.now() < until) {
        await new Promise((r) => setTimeout(r, 5000));
        j = await call.api('GET', `/api/umzug/jobs/${encodeURIComponent(String(j.id))}`, { location: l });
      }
      return jobBrief(j);
    },
  },
  {
    name: 'ghl_umzug_status',
    title: 'Migration: progress and report',
    description: 'Migration status (running, paused, complete, failed, rolled back), progress by step, per-area report (created/updated/skipped/errors), and warnings. Without job_id, returns the latest migration for the sub-account.',
    inputSchema: obj({ ...LOC, job_id: { type: 'string' } }, []),
    annotations: RO,
    run: async (call, a) => {
      const l = loc(call, a);
      let id = a.job_id as string | undefined;
      if (!id) {
        const list = await call.api('GET', '/api/umzug/jobs', { location: l });
        if (!list.length) return { jobs: 0, hint: 'No migration yet. Use ghl_umzug_sources to get started.' };
        id = list[0].id;
      }
      const j = await call.api('GET', `/api/umzug/jobs/${encodeURIComponent(String(id))}`, { location: l });
      return { ...jobBrief(j), undo: j.undo ?? undefined };
    },
  },
  {
    name: 'ghl_mail_domain_check',
    title: 'Check email delivery (SPF, DKIM, DMARC, MX)',
    description: 'Checks a sub-account sender domain (or a supplied domain) over DNS: SPF (single record, termination, at most 10 lookups, included providers), DKIM (provider selectors for Amazon SES, Postmark, Resend, Brevo, Mailgun, SMTP), DMARC, and MX. Returns an overall status, each check’s status and findings, English remediation steps, and DNS records to copy. Use when emails land in spam, before a first campaign, or after a migration. The check only saves its result in the domain list.',
    inputSchema: obj({ ...LOC, domain: { type: 'string', description: 'Domain such as example.com; omit to use the sender address domain' } }, []),
    annotations: RO,
    klassFor: () => 'read',
    run: async (call, a) => {
      const r = await call.api('POST', '/api/mail-domains/check', { location: loc(call, a), body: { domain: a.domain } });
      const res = r.result;
      return {
        domain: r.domain,
        provider: r.provider_label,
        status: res.status,
        summary: res.summary,
        checked_at: res.checked_at,
        checks: (res.checks as any[]).map((c) => ({ check: c.label, status: c.status, finding: c.summary, problems: c.problems, steps: c.status === 'ok' ? undefined : c.steps, records_to_add: c.status === 'ok' ? undefined : c.records.map((x: any) => `${x.type} ${x.host} ${x.priority !== undefined ? `${x.priority} ` : ''}${x.value}${x.note ? ` (${x.note})` : ''}`), optional: c.optional || undefined })),
        notes: res.notes,
        link: link('settings/deliverability'),
      };
    },
  },
];

export const umzugToolsModule: Module = {
  name: 'umzug-tools',
  register(app) {
    app.services.mcpTools = [...(app.services.mcpTools ?? []), ...UMZUG_TOOLS];
  },
};
