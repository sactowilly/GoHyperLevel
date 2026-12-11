import type { App, Module } from '../core/app.js';
import { isRelay } from '../core/app.js';
import { HttpError, notFound, str, type Ctx, type User } from '../core/http.js';
import { createHash } from 'node:crypto';
import { id, now, sha256, token } from '../core/util.js';
import { portableMarkdown } from '../services/wiki-markdown.js';
import { APP_VERSION } from '../version.js';
import { classify } from '../services/agent-safety.js';
import { BUILTIN_SKILLS, findSkillFile, skillEntry, skillName, wikiSkill, type Skill } from '../services/mcp-skills.js';
import {
  argsDigest,
  clientCan,
  complete,
  confirmAnswer,
  confirmRequest,
  ERR,
  EXT,
  headerProblem,
  LEGACY_VERSIONS,
  META,
  MODERN_VERSIONS,
  openState,
  requestMeta,
  sealState,
  SUPPORTED_VERSIONS,
} from '../services/mcp-ext.js';

/**
 * Agency API keys (all sub-accounts at once, read-only or read/write) and an MCP endpoint
 * (Model Context Protocol, Streamable HTTP with JSON responses) at /mcp, so Claude and other
 * assistants can run the agency: projects, contacts, pipelines, tasks, mail, social posts.
 * Every tool is a thin relay onto the REST API, so permissions, validation and the audit log apply.
 */

/** Versions of the initialize handshake ("legacy"); modern requests carry 2026-07-28 in _meta (services/mcp-ext.ts). */
const PROTOCOL_VERSIONS = LEGACY_VERSIONS;

type Json = Record<string, any>;
/** Other modules add their own tools via `app.services.mcpTools` (see docs.ts). */
export interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: Json;
  annotations: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean };
  agencyOnly?: boolean;
  /** The HyperLevel Agent's class for this call when it depends on the arguments (e.g. plan only vs. build); defaults to the annotations. */
  klassFor?: (args: Json) => 'read' | 'write' | 'sensitive';
  /** The result is third-party text (messages, notes, search hits): the agent treats it as untrusted data (agent-tools.ts). */
  untrusted?: boolean;
  /** Part of the agent's safety level "Termin buchen": free slots and booking them run without confirmation there (modules/ai-booking.ts). */
  booking?: boolean;
  /**
   * Long-running: for a client that declares the Tasks extension, tools/call returns a task handle at once and this runs in the
   * background (e.g. waits for a media job until it is done); without it the tool runs as usual.
   */
  task?: (call: Caller, args: Json) => Promise<unknown>;
  /** Top-level arguments that take a file (schema marked `x-mcp-file`, File Uploads extension): the bytes come by upload. */
  fileArgs?: string[];
  /** Set at registration: the module that added the tool (core/app.ts). */
  module?: string;
  run: (call: Caller, args: Json) => Promise<unknown>;
}
export interface Caller {
  api: (method: string, path: string, opts?: { body?: unknown; location?: string }) => Promise<any>;
  agency: boolean;
  locationId?: string;
  /** Whether the person behind the call has the area of a route (set by the in-app agent; absent = the route decides). */
  can?: (method: string, path: string) => boolean;
  /** Who is calling (key, OAuth grant): tasks, confirmations and uploads are bound to it. */
  principal?: string;
}

const LOC = { location_id: { type: 'string', description: 'Sub-account/project ID (from ghl_list_projects)' } };
const obj = (props: Json, required: string[] = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
const RO = { readOnlyHint: true, openWorldHint: false };
const W = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

const q = (params: Record<string, unknown>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') s.set(k, String(v));
  const out = s.toString();
  return out ? `?${out}` : '';
};

async function stageId(call: Caller, loc: string, pipelineId: string | undefined, stage: string | undefined) {
  if (!stage) return undefined;
  const pipes: any[] = await call.api('GET', '/api/pipelines', { location: loc });
  const list = pipelineId ? pipes.filter((p) => p.id === pipelineId) : pipes;
  const wanted = String(stage).toLowerCase();
  for (const p of list) {
    const s = p.stages.find((x: any) => x.id === stage || String(x.name).toLowerCase() === wanted);
    if (s) return s.id;
  }
  throw new HttpError(400, `Stage “${stage}” not found; available: ${list.flatMap((p) => p.stages.map((s: any) => s.name)).join(', ')}`);
}

export const TOOLS: Tool[] = [
  {
    name: 'ghl_list_projects',
    title: 'List projects',
    description: 'List all projects/sub-accounts with their profile (status, website, uptime) and metrics (contacts, open deals, tasks, unread messages, drafts).',
    inputSchema: obj({}),
    annotations: RO,
    run: async (call) => {
      if (!call.agency) return [{ ...(await call.api('GET', '/api/location')), project: await call.api('GET', '/api/project') }];
      const list: any[] = await call.api('GET', '/api/agency/projects');
      return list.map((l) => ({ id: l.id, name: l.name, status: l.profile.status, tagline: l.profile.tagline, website: l.profile.website, uptime: l.profile.uptime, stats: l.stats }));
    },
  },
  {
    name: 'ghl_get_project',
    title: 'Project profile',
    description: 'Get a project profile (description, goals, links, repositories, servers, KPIs, notes), metrics, and pipelines.',
    inputSchema: obj({ ...LOC }, ['location_id']),
    annotations: RO,
    run: async (call, a) => ({ project: await call.api('GET', '/api/project', { location: a.location_id }), pipelines: await call.api('GET', '/api/pipelines', { location: a.location_id }) }),
  },
  {
    name: 'ghl_create_project',
    title: "Create project",
    description: 'Create a project as a sub-account, optionally with a profile. Returns the new location_id.',
    inputSchema: obj(
      {
        name: { type: 'string', description: 'Project name, for example "Example Project"' },
        timezone: { type: 'string', description: 'IANA-Zeitzone, Standard Europe/Berlin' },
        profile: { type: 'object', description: 'Felder wie bei ghl_update_project' },
      },
      ['name'],
    ),
    annotations: W,
    agencyOnly: true,
    run: async (call, a) => {
      const loc = await call.api('POST', '/api/locations', { body: { name: a.name, timezone: a.timezone } });
      const project = a.profile ? await call.api('PUT', '/api/project', { location: loc.id, body: a.profile }) : null;
      return { location_id: loc.id, name: loc.name, project };
    },
  },
  {
    name: 'ghl_update_project',
    title: 'Update project profile',
    description: 'Update a project profile. Only supplied fields are changed. status: idee|entwicklung|beta|live|pausiert|archiviert. links: [{label,url}], repos: [string], servers: [{name,detail}], kpis: [{label,value,target}], claude_sessions: [{label,url}] (claude.ai links or session_… IDs open the project Claude session), codex_sessions: [{label,url}] (chatgpt.com/codex links or task_… IDs open the project Codex task).',
    inputSchema: obj(
      {
        ...LOC,
        status: { type: 'string', enum: ['idee', 'entwicklung', 'beta', 'live', 'pausiert', 'archiviert'] },
        category: { type: 'string' },
        tagline: { type: 'string' },
        description: { type: 'string' },
        website: { type: 'string' },
        goals: { type: 'string' },
        notes: { type: 'string' },
        priority: { type: 'integer', minimum: 0, maximum: 5 },
        links: { type: 'array', items: { type: 'object' } },
        repos: { type: 'array', items: { type: 'string' } },
        servers: { type: 'array', items: { type: 'object' } },
        kpis: { type: 'array', items: { type: 'object' } },
        claude_sessions: { type: 'array', items: { type: 'object' }, description: '[{label, url}] – Claude sessions for the project' },
        codex_sessions: { type: 'array', items: { type: 'object' }, description: '[{label, url}] – Codex tasks/environments for the project (chatgpt.com/codex/…)' },
        monitor: { type: 'boolean', description: 'Check the website every 10 minutes' },
      },
      ['location_id'],
    ),
    annotations: { ...W, idempotentHint: true },
    run: async (call, a) => {
      const { location_id, ...rest } = a;
      return call.api('PUT', '/api/project', { location: location_id, body: rest });
    },
  },
  {
    name: 'ghl_search_contacts',
    title: 'Search contacts',
    description: 'Search project contacts by text (name, email, phone, company) and/or tag.',
    inputSchema: obj({ ...LOC, query: { type: 'string' }, tag: { type: 'string' }, limit: { type: 'integer', minimum: 1, maximum: 200 } }, ['location_id']),
    annotations: RO,
    run: async (call, a) => {
      const r = await call.api('GET', `/api/contacts${q({ q: a.query, tag: a.tag, limit: a.limit ?? 25 })}`, { location: a.location_id });
      return { total: r.total, contacts: (r.contacts ?? []).map((c: any) => ({ id: c.id, name: [c.first_name, c.last_name].filter(Boolean).join(' '), email: c.email, phone: c.phone, company: c.company, tags: c.tags, source: c.source })) };
    },
  },
  {
    name: 'ghl_get_contact',
    title: 'Get contact',
    description: 'Get a contact with all fields, notes, and recent activity.',
    inputSchema: obj({ ...LOC, contact_id: { type: 'string' } }, ['location_id', 'contact_id']),
    annotations: RO,
    run: (call, a) => call.api('GET', `/api/contacts/${encodeURIComponent(a.contact_id)}`, { location: a.location_id }),
  },
  {
    name: 'ghl_upsert_contact',
    title: 'Create or update contact',
    description: 'Create or update a contact (matched by email or phone). Tags are appended.',
    inputSchema: obj(
      {
        ...LOC,
        first_name: { type: 'string' },
        last_name: { type: 'string' },
        name: { type: 'string', description: 'Full name (alternative to first_name and last_name)' },
        email: { type: 'string' },
        phone: { type: 'string' },
        company: { type: 'string' },
        website: { type: 'string' },
        city: { type: 'string' },
        source: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        custom: { type: 'object', description: 'Custom fields {key: value}' },
      },
      ['location_id'],
    ),
    annotations: { ...W, idempotentHint: true },
    run: async (call, a) => {
      const { location_id, ...body } = a;
      return call.api('POST', '/api/contacts', { location: location_id, body });
    },
  },
  {
    name: 'ghl_add_note',
    title: 'Add contact note',
    description: 'Add a note to a contact.',
    inputSchema: obj({ ...LOC, contact_id: { type: 'string' }, body: { type: 'string' } }, ['location_id', 'contact_id', 'body']),
    annotations: W,
    run: (call, a) => call.api('POST', `/api/contacts/${encodeURIComponent(a.contact_id)}/notes`, { location: a.location_id, body: { body: a.body } }),
  },
  {
    name: 'ghl_list_pipelines',
    title: 'List pipelines',
    description: 'List a project’s pipelines and their stages (id and name).',
    inputSchema: obj({ ...LOC }, ['location_id']),
    annotations: RO,
    run: (call, a) => call.api('GET', '/api/pipelines', { location: a.location_id }),
  },
  {
    name: 'ghl_create_pipeline',
    title: 'Create pipeline',
    description: 'Create a pipeline with stages in order, for example ["Research","Draft","Contacted","Meeting","Won"].',
    inputSchema: obj({ ...LOC, name: { type: 'string' }, stages: { type: 'array', items: { type: 'string' }, minItems: 1 } }, ['location_id', 'name', 'stages']),
    annotations: W,
    run: (call, a) => call.api('POST', '/api/pipelines', { location: a.location_id, body: { name: a.name, stages: a.stages } }),
  },
  {
    name: 'ghl_list_opportunities',
    title: 'Deals/Opportunities',
    description: 'List a project’s opportunities, optionally filtered by pipeline and status (open|won|lost|abandoned).',
    inputSchema: obj({ ...LOC, pipeline_id: { type: 'string' }, status: { type: 'string', enum: ['open', 'won', 'lost', 'abandoned'] } }, ['location_id']),
    annotations: RO,
    run: async (call, a) => {
      const r = await call.api('GET', `/api/opportunities${q({ pipeline_id: a.pipeline_id, status: a.status })}`, { location: a.location_id });
      const list = Array.isArray(r) ? r : (r.opportunities ?? r);
      return (list as any[]).map((o) => ({ id: o.id, name: o.name, pipeline_id: o.pipeline_id, stage_id: o.stage_id, stage: o.stage_name, status: o.status, value: o.value, currency: o.currency, expected_close_date: o.expected_close_date, lost_reason: o.lost_reason || undefined, contact_id: o.contact_id, contact: [o.first_name, o.last_name].filter(Boolean).join(' ') || o.email, source: o.source, updated_at: o.updated_at }));
    },
  },
  {
    name: 'ghl_create_opportunity',
    title: "Add deal",
    description: 'Create an opportunity in a pipeline. stage = stage name or ID. Provide a contact using contact_id or contact {email, first_name, last_name, company}; the contact is created or matched. Optionally provide an expected close date (YYYY-MM-DD) and currency.',
    inputSchema: obj(
      {
        ...LOC,
        pipeline_id: { type: 'string' },
        stage: { type: 'string' },
        name: { type: 'string' },
        value: { type: 'number', description: 'Value in whole currency units (defaults to euros)' },
        currency: { type: 'string', description: 'ISO currency code, for example EUR, USD, CHF (defaults to EUR)' },
        expected_close_date: { type: 'string', description: 'Expected close date, YYYY-MM-DD' },
        contact_id: { type: 'string' },
        contact: { type: 'object' },
        source: { type: 'string' },
      },
      ['location_id', 'pipeline_id', 'name'],
    ),
    annotations: W,
    run: async (call, a) => {
      if (!a.contact_id && !a.contact) throw new HttpError(400, "Give contact_id or contact");
      const stage_id = await stageId(call, a.location_id, a.pipeline_id, a.stage);
      return call.api('POST', '/api/opportunities', { location: a.location_id, body: { pipeline_id: a.pipeline_id, stage_id, name: a.name, value: a.value, currency: a.currency, expected_close_date: a.expected_close_date, contact_id: a.contact_id, contact: a.contact, source: a.source } });
    },
  },
  {
    name: 'ghl_update_opportunity',
    title: "Update deal",
    description: 'Move an opportunity (stage = name or ID), or change its status (open|won|lost|abandoned), value, currency, expected close date (YYYY-MM-DD; empty clears it), or name. When status is lost, lost_reason is required (short text, for example "Price too high").',
    inputSchema: obj(
      {
        ...LOC,
        opportunity_id: { type: 'string' },
        stage: { type: 'string' },
        status: { type: 'string', enum: ['open', 'won', 'lost', 'abandoned'] },
        lost_reason: { type: 'string', description: 'Pflicht bei status=lost: Grund des Verlusts' },
        value: { type: 'number' },
        currency: { type: 'string', description: 'ISO-Code, z. B. EUR, USD, CHF' },
        expected_close_date: { type: 'string', description: 'YYYY-MM-DD; an empty string clears the date' },
        name: { type: 'string' },
      },
      ['location_id', 'opportunity_id'],
    ),
    annotations: { ...W, idempotentHint: true },
    run: async (call, a) => {
      const body: Json = {};
      if (a.stage) {
        const all = await call.api('GET', '/api/opportunities', { location: a.location_id });
        const opp = (Array.isArray(all) ? all : (all.opportunities ?? [])).find((o: any) => o.id === a.opportunity_id);
        if (!opp) throw new HttpError(404, "Opportunity not found");
        body.stage_id = await stageId(call, a.location_id, opp.pipeline_id, a.stage);
      }
      for (const k of ['status', 'value', 'name', 'lost_reason', 'currency', 'expected_close_date']) if (a[k] !== undefined) body[k] = a[k];
      return call.api('PATCH', `/api/opportunities/${encodeURIComponent(a.opportunity_id)}`, { location: a.location_id, body });
    },
  },
  {
    name: 'ghl_list_tasks',
    title: 'List tasks',
    description: 'List a project’s tasks (status open|done).',
    inputSchema: obj({ ...LOC, status: { type: 'string', enum: ['open', 'done'] } }, ['location_id']),
    annotations: RO,
    run: (call, a) => call.api('GET', `/api/tasks${q({ status: a.status ?? 'open' })}`, { location: a.location_id }),
  },
  {
    name: 'ghl_list_all_tasks',
    title: 'List all open tasks',
    description: 'List open tasks across all projects, sorted by due date, with project names and location_id values.',
    inputSchema: obj({ status: { type: 'string', enum: ['open', 'done'] } }),
    annotations: RO,
    agencyOnly: true,
    run: async (call, a) => (await call.api('GET', `/api/agency/tasks${q({ status: a.status })}`)).map((t: any) => ({ id: t.id, project: t.project, location_id: t.location_id, title: t.title, due_at: t.due_at, done: !!t.done })),
  },
  {
    name: 'ghl_create_task',
    title: 'Create task',
    description: 'Create a task, optionally with a due date (ISO date) and contact.',
    inputSchema: obj({ ...LOC, title: { type: 'string' }, description: { type: 'string' }, due_at: { type: 'string', description: 'ISO 8601, z. B. 2026-10-10T09:00:00Z' }, contact_id: { type: 'string' } }, ['location_id', 'title']),
    annotations: W,
    run: (call, a) => call.api('POST', '/api/tasks', { location: a.location_id, body: { title: a.title, description: a.description, due_at: a.due_at, contact_id: a.contact_id } }),
  },
  {
    name: 'ghl_complete_task',
    title: 'Complete task',
    description: 'Mark a task as complete (done=false reopens it).',
    inputSchema: obj({ ...LOC, task_id: { type: 'string' }, done: { type: 'boolean' } }, ['location_id', 'task_id']),
    annotations: { ...W, idempotentHint: true },
    run: (call, a) => call.api('PATCH', `/api/tasks/${encodeURIComponent(a.task_id)}`, { location: a.location_id, body: { done: a.done ?? true } }),
  },
  {
    name: 'ghl_list_conversations',
    title: 'List conversations',
    description: 'List a project’s inbox (filter all|unread|starred, query = search text).',
    inputSchema: obj({ ...LOC, filter: { type: 'string', enum: ['all', 'unread', 'starred'] }, query: { type: 'string' }, limit: { type: 'integer' } }, ['location_id']),
    annotations: RO,
    run: async (call, a) => {
      const list: any[] = await call.api('GET', `/api/conversations${q({ filter: a.filter === 'all' ? '' : a.filter, q: a.query, limit: a.limit ?? 30 })}`, { location: a.location_id });
      return list.map((v) => ({ id: v.id, contact_id: v.contact_id, contact: [v.first_name, v.last_name].filter(Boolean).join(' ') || v.email, unread: v.unread, last_message: v.last_message, last_message_at: v.last_message_at }));
    },
  },
  {
    name: 'ghl_get_conversation',
    title: 'Get conversation',
    description: 'Get all messages in a conversation, including drafts.',
    inputSchema: obj({ ...LOC, conversation_id: { type: 'string' } }, ['location_id', 'conversation_id']),
    annotations: RO,
    run: async (call, a) => {
      const r = await call.api('GET', `/api/conversations/${encodeURIComponent(a.conversation_id)}/messages`, { location: a.location_id });
      return { contact: r.contact, messages: (r.messages ?? []).map((m: any) => ({ id: m.id, at: m.created_at, channel: m.channel, direction: m.direction, status: m.status, subject: m.subject, body: String(m.body).slice(0, 4000) })) };
    },
  },
  {
    name: 'ghl_list_drafts',
    title: 'List email drafts',
    description: 'List all unsent drafts in a project.',
    inputSchema: obj({ ...LOC }, ['location_id']),
    annotations: RO,
    run: (call, a) => call.api('GET', '/api/conversations/drafts', { location: a.location_id }),
  },
  {
    name: 'ghl_import_emails',
    title: 'Import emails',
    description:
      'Import emails (for example, from Gmail) into a project’s conversations. messages: [{external_id (for example, Gmail message ID, used to detect duplicates), direction in|out, status? "draft", from, to: [..], subject, body, date (ISO), contact?: {email,name,company}}]. Maximum 500 per request.',
    inputSchema: obj({ ...LOC, messages: { type: 'array', items: { type: 'object' } }, source: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } }, own_address: { type: 'string', description: 'Your address, used to identify outgoing email' } }, ['location_id', 'messages']),
    annotations: { ...W, idempotentHint: true },
    run: async (call, a) => {
      const { location_id, ...body } = a;
      return call.api('POST', '/api/conversations/import', { location: location_id, body });
    },
  },
  {
    name: 'ghl_send_message',
    title: 'Send message',
    description: 'Send an email or SMS to a contact through the configured provider. whatsapp/messenger/instagram: free-form text is allowed only within 24 hours of the contact’s last message (use ghl_send_whatsapp for WhatsApp templates). telegram/discord: only to contacts who have already messaged there. push: browser notification (subject = title).',
    inputSchema: obj({ ...LOC, contact_id: { type: 'string' }, channel: { type: 'string', enum: ['email', 'sms', 'whatsapp', 'messenger', 'instagram'] }, subject: { type: 'string' }, body: { type: 'string' } }, ['location_id', 'contact_id', 'channel', 'body']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    run: (call, a) => call.api('POST', '/api/messages', { location: a.location_id, body: { contact_id: a.contact_id, channel: a.channel, subject: a.subject, body: a.body } }),
  },
  {
    name: 'ghl_dashboard',
    title: 'Project dashboard',
    description: 'Get project metrics (leads, pipeline, appointments, revenue, sources).',
    inputSchema: obj({ ...LOC, days: { type: 'integer', description: 'Zeitraum in Tagen, Standard 30' } }, ['location_id']),
    annotations: RO,
    run: (call, a) => call.api('GET', `/api/dashboard${q({ days: a.days })}`, { location: a.location_id }),
  },
  {
    name: 'ghl_list_social_posts',
    title: 'List social posts',
    description: 'List scheduled and published social posts (via Postiz) for a time range (ISO from/to, defaults to −7 through +35 days).',
    inputSchema: obj({ ...LOC, from: { type: 'string' }, to: { type: 'string' } }, ['location_id']),
    annotations: RO,
    run: (call, a) => call.api('GET', `/api/social/posts${q({ from: a.from, to: a.to })}`, { location: a.location_id }),
  },
  {
    name: 'ghl_create_social_post',
    title: 'Create social post',
    description: 'Create a social post. Defaults to a draft (type "draft"); "schedule" requires date (ISO), and "now" publishes immediately. Get channel IDs from GET /api/social (ghl_get_project does not include them; use ghl_list_social_channels).',
    inputSchema: obj({ ...LOC, integration_ids: { type: 'array', items: { type: 'string' } }, content: { type: 'string' }, type: { type: 'string', enum: ['draft', 'schedule', 'now'] }, date: { type: 'string' } }, ['location_id', 'integration_ids', 'content']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    run: (call, a) => call.api('POST', '/api/social/posts', { location: a.location_id, body: { integration_ids: a.integration_ids, content: a.content, type: a.type ?? 'draft', date: a.date } }),
  },
  {
    name: 'ghl_list_social_channels',
    title: 'List social channels',
    description: 'List a project’s social channels (IDs for ghl_create_social_post).',
    inputSchema: obj({ ...LOC }, ['location_id']),
    annotations: RO,
    run: async (call, a) => (await call.api('GET', '/api/social', { location: a.location_id })).channels,
  },
  {
    name: 'ghl_audit_log',
    title: 'Audit log',
    description: 'See who changed what and when, including changes made through the API and MCP.',
    inputSchema: obj({ location_id: { type: 'string' }, limit: { type: 'integer', maximum: 500 }, query: { type: 'string' } }),
    annotations: RO,
    agencyOnly: true,
    run: (call, a) => call.api('GET', `/api/admin/audit${q({ location_id: a.location_id, limit: a.limit ?? 50, q: a.query })}`),
  },
];

const describe = (t: Tool) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema, annotations: { title: t.title, ...t.annotations } });

/** The two tools of the compact mode: find a tool by keyword, then run it by name. */
export const COMPACT_TOOLS = [
  {
    name: 'ghl_search',
    title: 'Search tools',
    description:
      'Search all HyperLevel tools (CRM, deals, tasks, inbox, invoices, social, courses, accounting, and more) by keyword. English keywords are recommended; common German search terms are also supported. Returns the best matches with their names, descriptions, and inputSchema. Run a result with ghl_execute. For routes without a dedicated tool, use ghl_api_routes and ghl_api.',
    inputSchema: obj({ query: { type: 'string', description: 'Keywords, for example "create contact", "invoice", "deal stage"' }, limit: { type: 'integer', minimum: 1, maximum: 20, description: 'Maximum number of results (defaults to 8)' } }, ['query']),
    annotations: { title: 'Search tools', ...RO },
  },
  {
    name: 'ghl_execute',
    title: 'Run tool',
    description: 'Run a tool found by ghl_search: tool = its name (for example, "ghl_upsert_contact"), arguments = an object matching its inputSchema. The same permissions, confirmations, and audit log apply as for a direct call.',
    inputSchema: obj({ tool: { type: 'string', description: 'Tool name returned by ghl_search' }, arguments: { type: 'object', description: 'Arguments matching the tool inputSchema' } }, ['tool']),
    annotations: { title: 'Run tool', readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  },
];

const SYNONYMS: Record<string, string[]> = {
  contact: ['kontakt', 'kunde', 'lead', 'person'], kontakt: ['contact'], kunde: ['contact'], deal: ['opportunit', 'pipeline'], opportunity: ['deal'],
  invoice: ['rechnung', 'rechnungen'], rechnung: ['invoice'], rechnungen: ['invoice'], task: ['aufgabe', 'todo'], aufgabe: ['task'], message: ['nachricht', 'mail', 'sms'], nachricht: ['message', 'send'],
  appointment: ['termin', 'calendar', 'booking'], termin: ['appointment', 'calendar'], create: ['anlegen', 'erstellen', 'upsert'], anlegen: ['create', 'upsert'],
  erstellen: ['create'], list: ['liste', 'alle'], liste: ['list'], delete: ['löschen', 'entfernen'], löschen: ['delete'], update: ['ändern', 'bearbeiten'],
  ändern: ['update'], send: ['senden', 'schicken'], senden: ['send'], schicken: ['send'], post: ['beitrag', 'social'], beitrag: ['post'], project: ['projekt', 'projekte', 'location'],
  projekt: ['project'], projekte: ['project'], company: ['firma', 'unternehmen'], firma: ['company'], note: ['notiz'], notiz: ['note'], workflow: ['automation'], automation: ['workflow'],
};
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9äöüß]+/).filter((w) => w.length > 1);

/** Ranks tools by keyword hits in name (strongest), title and description; legacy German input synonyms remain supported. */
export function searchTools(list: Tool[], query: string, limit = 8) {
  const terms = words(query);
  const max = Math.min(20, Math.max(1, Number.isFinite(limit) ? Math.floor(limit) : 8));
  if (!terms.length) return { total: list.length, hint: 'Enter keywords, for example "contact", "invoice", or "deal"', tools: [] as ReturnType<typeof describe>[] };
  const scored = list
    .map((t) => {
      const name = t.name.toLowerCase();
      const title = t.title.toLowerCase();
      const desc = t.description.toLowerCase();
      let score = 0;
      let hits = 0;
      for (const term of terms) {
        let best = 0;
        for (const [w, weight] of [[term, 1] as [string, number], ...(SYNONYMS[term] ?? []).map((x): [string, number] => [x, 0.6])]) {
          best = Math.max(best, ((name.includes(w) ? 6 : 0) + (title.includes(w) ? 3 : 0) + (desc.includes(w) ? 1 : 0)) * weight);
        }
        if (best > 0) hits++;
        score += best;
      }
      return { t, score: score * (hits / terms.length) };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.t.name.length - b.t.name.length || a.t.name.localeCompare(b.t.name))
    .slice(0, max);
  return { total: list.length, tools: scored.map(({ t }) => describe(t)) };
}

function checkArgs(tool: Tool, args: Json) {
  const req: string[] = tool.inputSchema.required ?? [];
  const missing = req.filter((k) => args[k] === undefined || args[k] === null || args[k] === '');
  if (missing.length) throw new RpcError(-32602, `Missing parameters for ${tool.name}: ${missing.join(', ')}`);
}

const TYPE_WORD: Record<string, string> = { string: 'text', integer: 'an integer', number: 'a number', boolean: 'true or false', array: 'a list', object: 'an object' };
const INVALID = Symbol('invalid');
const isPlain = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
const fits = (v: unknown, type: string) =>
  type === 'string' ? typeof v === 'string' : type === 'integer' || type === 'number' ? typeof v === 'number' && Number.isFinite(v) : type === 'boolean' ? typeof v === 'boolean' : type === 'array' ? Array.isArray(v) : type === 'object' ? isPlain(v) : type === 'null' ? v === null : true;
function coerce(v: unknown, types: string[]): unknown {
  if (types.some((type) => fits(v, type))) return v;
  for (const type of types) {
    if (type === 'string' && ((typeof v === 'number' && Number.isFinite(v)) || typeof v === 'boolean')) return String(v);
    if ((type === 'integer' || type === 'number') && typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
    if (type === 'boolean' && (typeof v === 'string' || typeof v === 'number')) {
      const s = String(v).trim().toLowerCase();
      if (['true', '1', 'ja', 'yes'].includes(s)) return true;
      if (['false', '0', 'nein', 'no'].includes(s)) return false;
    }
    // Language models now and then send a list or an object as a JSON string.
    if ((type === 'array' || type === 'object') && typeof v === 'string' && /^\s*[[{]/.test(v)) {
      try {
        const parsed = JSON.parse(v);
        if (fits(parsed, type)) return parsed;
      } catch {
        /* not JSON */
      }
    }
  }
  return INVALID;
}

/**
 * A tool call's arguments checked against the tool's input schema (top-level properties): near misses are converted (a number
 * for a text, "5" for a number, "false" for a boolean, a list or object sent as JSON text), anything else is refused with a
 * clear message instead of reaching the handler and coming back as "x.map is not a function". Unknown properties stay as they are.
 * Used by the MCP endpoint and the in-app agent (services/agent-tools.ts); throws HttpError 400.
 */
export function normalizeArgs(tool: Pick<Tool, 'name' | 'inputSchema'>, input: unknown): Json {
  if (input === undefined || input === null) return {};
  if (!isPlain(input)) throw new HttpError(400, `The arguments for ${tool.name} must be an object`);
  const props: Json = tool.inputSchema?.properties ?? {};
  const out: Json = { ...(input as Json) };
  for (const [k, v] of Object.entries(out)) {
    const s = props[k];
    if (!s || v === undefined || v === null) continue;
    const types: string[] = (Array.isArray(s.type) ? s.type : [s.type]).filter((x: unknown): x is string => typeof x === 'string');
    if (!types.length) continue;
    const fixed = coerce(v, types);
    if (fixed === INVALID) throw new HttpError(400, `Parameter “${k}” must be ${types.map((x) => TYPE_WORD[x] ?? x).join(' or ')}`);
    out[k] = fixed;
  }
  return out;
}

/**
 * Read-only tools on a read-only connection (agency key or OAuth grant with scope "read"): a few of them ask the API with a POST
 * that does not change anything (reports, calculations, a dry run). The relay marks such calls with a one-time token that only
 * this process knows, and the read-only check lets them through (`isReadOnlyToolRelay`). Tools from external MCP servers never get one.
 */
const readToolTokens = new Set<string>();
export function isReadOnlyToolRelay(ctx: Ctx): boolean {
  const t = ctx.req.headers['x-pghl-read-tool'];
  return isRelay(ctx) && typeof t === 'string' && readToolTokens.has(t);
}

class RpcError extends Error {
  constructor(
    public code: number,
    message: string,
    public data?: unknown,
    /** HTTP status for a single (non-batch) modern request (400 for version/header errors, 404 for an unknown method). */
    public http?: number,
    /** File Uploads: the error body has no jsonrpc/id (MissingRequiredClientCapability). */
    public bare?: boolean,
  ) {
    super(message);
  }
}

function keyUser(app: App, k: any): User {
  const creator = (k.created_by && app.db.get('SELECT * FROM users WHERE id = ?', k.created_by)) || app.db.get(`SELECT * FROM users WHERE role = 'admin' ORDER BY created_at LIMIT 1`);
  return { id: creator?.id ?? `key:${k.id}`, email: creator?.email ?? '', name: `API: ${k.name}`, role: 'admin', locations: [], permissions: null };
}

export const mcpModule: Module = {
  name: 'mcp',
  migrations: [
    [
      '001-init',
      `CREATE TABLE agency_api_keys (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, prefix TEXT NOT NULL, key_hash TEXT NOT NULL UNIQUE, scope TEXT NOT NULL DEFAULT 'write',
        created_by TEXT, created_at TEXT NOT NULL, last_used_at TEXT
      );`,
    ],
    [
      '002-modern',
      // Tasks (long-running tool calls) and File Uploads (staged bytes between the two tools/call of an upload).
      `CREATE TABLE mcp_tasks (
        id TEXT PRIMARY KEY, principal TEXT NOT NULL, tool TEXT NOT NULL, status TEXT NOT NULL, status_message TEXT NOT NULL DEFAULT '',
        result TEXT, error TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, expires_at TEXT NOT NULL
      );
      CREATE INDEX mcp_tasks_expiry ON mcp_tasks(expires_at);
      CREATE TABLE mcp_uploads (
        id TEXT PRIMARY KEY, principal TEXT NOT NULL, tool TEXT NOT NULL, digest TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL, expires_at TEXT NOT NULL
      );
      CREATE TABLE mcp_upload_files (
        token TEXT PRIMARY KEY, upload_id TEXT NOT NULL REFERENCES mcp_uploads(id) ON DELETE CASCADE, file_id TEXT NOT NULL,
        size INTEGER NOT NULL, data BLOB, received_at TEXT
      );
      CREATE INDEX mcp_uploads_expiry ON mcp_uploads(expires_at);`,
    ],
  ],
  register(app) {
    const { db, router } = app;
    // MCP is authenticated inside the handler (bearer key): tool arguments get the logged-in limit.
    app.services.bodyLimits = [
      ...(app.services.bodyLimits ?? []),
      {
        // Only with a known key: without one the request stays at the small public limit.
        match: (m: string, p: string, req: { headers: Record<string, any> }) => {
          if (m !== 'POST' || p !== '/mcp') return false;
          const bearer = String(req.headers.authorization ?? '').match(/^Bearer\s+(pghla?_\S+)$/i)?.[1];
          return !!bearer && !!db.get(`SELECT 1 AS x FROM ${bearer.startsWith('pghla_') ? 'agency_api_keys' : 'api_keys'} WHERE key_hash = ?`, sha256(bearer));
        },
        bytes: 12 * 1024 * 1024,
      },
    ];

    // Agency keys: act as an admin across all sub-accounts (location via x-location-id).
    app.bearerAuth.push((ctx: Ctx, tokenValue: string, auth) => {
      if (!tokenValue.startsWith('pghla_')) return false;
      const k = db.get('SELECT * FROM agency_api_keys WHERE key_hash = ?', sha256(tokenValue));
      if (!k) throw new HttpError(401, "Invalid agency key");
      if (k.scope === 'read' && ctx.method !== 'GET' && !isReadOnlyToolRelay(ctx)) throw new HttpError(403, "This key is read-only");
      db.run('UPDATE agency_api_keys SET last_used_at = ? WHERE id = ?', now(), k.id);
      ctx.user = keyUser(app, k);
      ctx.viaApiKey = true;
      ctx.scope = k.scope;
      ctx.via = isRelay(ctx) ? 'mcp' : 'agency_key';
      if (auth === 'location') {
        const loc = String(ctx.req.headers['x-location-id'] ?? ctx.query.get('locationId') ?? '');
        if (!loc) throw new HttpError(400, "No sub-account selected (x-location-id)");
        if (!app.location(loc)) throw new HttpError(404, "Sub-account not found");
        ctx.locationId = loc;
      }
      return true;
    });

    // Keys manage data, not people, other keys, personal connections/devices or whole-database backups
    // (a leaked key must not be able to download password hashes and 2FA secrets).
    const KEY_BLOCKED = /^\/api\/(users|me|agency\/api-keys|auth|admin\/backups?|oauth|push|mobile\/(pair|devices|logout))(\/|$)/;
    app.guards.push((ctx) => {
      if ((ctx.via === 'agency_key' || ctx.via === 'mcp') && KEY_BLOCKED.test(ctx.path)) throw new HttpError(403, "Not allowed with an agency key");
    });
    // Read-only sub-account keys (api_keys.scope = 'read'): reading only – read-only MCP tools may still ask with a POST.
    app.guards.push((ctx) => {
      if (ctx.scope === 'read' && ctx.viaApiKey && !['GET', 'HEAD'].includes(ctx.method) && !isReadOnlyToolRelay(ctx)) throw new HttpError(403, "This key is read-only");
    });

    router.get('/api/agency/api-keys', 'admin', () => db.all('SELECT id, name, prefix, scope, created_at, last_used_at FROM agency_api_keys ORDER BY created_at DESC'));
    router.post('/api/agency/api-keys', 'admin', (ctx) => {
      if (ctx.viaApiKey) throw new HttpError(403, "Create keys only when signed in");
      const key = `pghla_${token(32)}`;
      const row = { id: id(), name: str(ctx.body.name, 'Name', { required: true, max: 100 }), prefix: key.slice(0, 12), key_hash: sha256(key), scope: ctx.body.scope === 'read' ? 'read' : 'write', created_by: ctx.user?.id ?? null, created_at: now() };
      db.insert('agency_api_keys', row);
      const { key_hash: _h, ...out } = row;
      return { ...out, key, mcp_url: `${app.baseUrl()}/mcp` };
    });
    router.delete('/api/agency/api-keys/:id', 'admin', (ctx) => {
      if (!db.run('DELETE FROM agency_api_keys WHERE id = ?', ctx.params.id).changes) throw notFound();
      return { ok: true };
    });

    // --- MCP endpoint -------------------------------------------------------------------
    // ghl_send_message offers every channel a module added to POST /api/messages (Telegram, Discord, push…).
    const withChannels = (t: Tool): Tool => {
      if (t.name !== 'ghl_send_message') return t;
      const extra = Object.keys(app.services.messageChannels ?? {});
      const channel = { ...t.inputSchema.properties.channel, enum: [...new Set(['email', 'sms', ...extra])] };
      return { ...t, inputSchema: { ...t.inputSchema, properties: { ...t.inputSchema.properties, channel } } };
    };
    const tools = (): Tool[] => [...TOOLS.map(withChannels), ...(app.services.mcpTools ?? [])];
    // Tools that depend on who calls (e.g. external MCP servers re-exposed per sub-account, modules/mcp-client.ts):
    // app.services.mcpToolSources = [...(…), async (caller) => Tool[]]. A failing source only drops its own tools.
    const callerTools = async (c: Caller): Promise<Tool[]> => {
      const out: Tool[] = [];
      for (const src of (app.services.mcpToolSources ?? []) as ((c: Caller) => Promise<Tool[]>)[]) {
        try {
          out.push(...(await src(c)));
        } catch (e) {
          console.error('[mcpToolSources]', (e as Error).message);
        }
      }
      return out;
    };
    /** Who a bearer is (agency key, sub-account key, OAuth token), or null. */
    const resolveCaller = (bearer: string): Caller | null => {
      if (bearer.startsWith('pghla_')) {
        const k = db.get<any>('SELECT id FROM agency_api_keys WHERE key_hash = ?', sha256(bearer));
        return k ? ({ agency: true, principal: `akey:${k.id}`, api: () => Promise.resolve() } as Caller) : null;
      }
      if (bearer.startsWith('pghl_')) {
        const k = db.get<any>('SELECT id, location_id FROM api_keys WHERE key_hash = ?', sha256(bearer));
        return k ? ({ agency: false, locationId: k.location_id, principal: `key:${k.id}`, api: () => Promise.resolve() } as Caller) : null;
      }
      if (!bearer) return null;
      // Other credentials, e.g. OAuth access tokens (modules/mcp-oauth.ts): same scoping as the keys.
      for (const resolve of (app.services.mcpAuth ?? []) as ((b: string) => { agency: boolean; locationId?: string; principal?: string } | null)[]) {
        const r = resolve(bearer);
        if (r) return { agency: r.agency, locationId: r.agency ? undefined : r.locationId, principal: r.principal ?? `token:${sha256(bearer).slice(0, 24)}`, api: () => Promise.resolve() } as Caller;
      }
      return null;
    };

    // --- Skills over MCP: built-in skills plus wiki pages in a space „Skills“ (services/mcp-skills.ts) -------------------------
    const skillsFor = (c: Caller): Skill[] => {
      const out: Skill[] = [...BUILTIN_SKILLS];
      const taken = new Set(out.map((s) => s.name));
      try {
        const rows = db.all<any>(
          `SELECT p.title, p.body, l.name AS loc_name FROM wiki_pages p JOIN wiki_spaces s ON s.id = p.space_id JOIN locations l ON l.id = p.location_id
           WHERE p.trashed_at IS NULL AND lower(trim(s.name)) IN ('skills', 'skill', 'mcp-skills', 'mcp skills') ${c.agency ? '' : 'AND p.location_id = ?'}
           ORDER BY l.name, p.position, p.title LIMIT 200`,
          ...(c.agency ? [] : [c.locationId]),
        );
        for (const r of rows) {
          if (!String(r.body ?? '').trim()) continue;
          let s = wikiSkill({ title: r.title, body: portableMarkdown(r.body, app.baseUrl()) }, c.agency ? `${skillName(r.loc_name)}-` : '');
          for (let i = 2; taken.has(s.name); i++) s = wikiSkill({ title: `${r.title} ${i}`, body: portableMarkdown(r.body, app.baseUrl()) }, c.agency ? `${skillName(r.loc_name)}-` : '');
          taken.add(s.name);
          out.push(s);
          if (out.length >= 100) break;
        }
      } catch (e) {
        // Without the wiki module there are only the built-in skills.
        if (!/no such table/i.test((e as Error).message)) console.error('[mcp skills]', (e as Error).message);
      }
      return out;
    };

    // --- Tasks (extension io.modelcontextprotocol/tasks) ---------------------------------------------------------------------
    const TASK_TTL_MS = 24 * 3600_000;
    const TERMINAL = new Set(['completed', 'failed', 'cancelled']);
    // A restart ends what ran in this process: such tasks fail instead of staying "working" forever.
    db.run(`UPDATE mcp_tasks SET status = 'failed', error = ?, status_message = 'Cancelled', updated_at = ? WHERE status = 'working'`, JSON.stringify({ code: -32603, message: 'The server restarted; please run the task again.' }), now());
    const taskView = (r: any) => ({
      taskId: r.id,
      status: r.status,
      ...(r.status_message ? { statusMessage: r.status_message } : {}),
      createdAt: r.created_at,
      lastUpdatedAt: r.updated_at,
      ttlMs: TASK_TTL_MS,
      pollIntervalMs: 3000,
      ...(r.status === 'completed' && r.result ? { result: JSON.parse(r.result) } : {}),
      ...(r.status === 'failed' && r.error ? { error: JSON.parse(r.error) } : {}),
    });
    const startTask = (c: Caller, t: Tool, work: () => Promise<any>) => {
      db.run('DELETE FROM mcp_tasks WHERE expires_at < ?', now());
      const row = { id: `task_${token(16)}`, principal: c.principal ?? '', tool: t.name, status: 'working', status_message: `${t.title} is running`, created_at: now(), updated_at: now(), expires_at: new Date(Date.now() + TASK_TTL_MS).toISOString() };
      db.insert('mcp_tasks', row);
      void (async () => {
        let res: any;
        try {
          res = await work();
        } catch (e) {
          res = { content: [{ type: 'text', text: `Error: ${(e as Error).message}` }], isError: true };
        }
        db.run(`UPDATE mcp_tasks SET status = 'completed', result = ?, status_message = ?, updated_at = ? WHERE id = ? AND status = 'working'`, JSON.stringify(complete(res)), res?.isError ? 'Failed' : 'Done', now(), row.id);
      })();
      return { resultType: 'task', ...taskView(row) };
    };
    const ownTask = (c: Caller, taskId: unknown) => {
      const r = typeof taskId === 'string' ? db.get<any>('SELECT * FROM mcp_tasks WHERE id = ? AND principal = ?', taskId, c.principal ?? '') : null;
      if (!r) throw new RpcError(-32602, 'Unknown task');
      return r;
    };

    // --- File Uploads (extension io.modelcontextprotocol/files, beta): bytes come by PUT between the two tools/call -------------
    const UPLOAD_TTL_MS = 60 * 60_000;
    const DEFAULT_MAX_FILE = 10 * 1024 * 1024;
    const maxFile = (t: Tool, arg: string) => Number(t.inputSchema?.properties?.[arg]?.['x-mcp-file']?.maxSize) || DEFAULT_MAX_FILE;
    const originOf = (ctx: Ctx) => {
      const host = String(ctx.req.headers['x-forwarded-host'] ?? ctx.req.headers.host ?? '').split(',')[0].trim();
      if (!host) return app.baseUrl();
      return /^(localhost|127\.|\[::1\])/.test(host) ? `http://${host}` : `https://${host}`;
    };
    const prevRaw = app.services.rawBodyLimit;
    app.services.rawBodyLimit = (method: string, path: string, req: any, cookies: Record<string, string>): number | undefined =>
      method === 'PUT' && path.startsWith('/mcp/uploads/') && req.headers.authorization ? 32 * 1024 * 1024 : prevRaw?.(method, path, req, cookies);
    router.add('PUT', '/mcp/uploads/:token', 'public', (ctx) => {
      const bearer = String(ctx.req.headers.authorization ?? '').match(/^Bearer\s+(.+)$/i)?.[1] ?? '';
      const c = resolveCaller(bearer);
      const f = db.get<any>('SELECT f.token, f.size, f.data IS NOT NULL AS has, u.principal, u.expires_at, u.used FROM mcp_upload_files f JOIN mcp_uploads u ON u.id = f.upload_id WHERE f.token = ?', ctx.params.token);
      const no = (status: number, error: string) => ({ __raw: true as const, status, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ error }) });
      if (!c || !f || f.principal !== c.principal || f.expires_at < now() || f.used) return no(404, 'Upload not found or expired');
      if (f.has) return no(409, 'This file has already arrived');
      const buf = ctx.rawBuffer ?? Buffer.alloc(0);
      if (buf.length !== f.size) return no(400, `File size mismatch (${buf.length} of ${f.size} bytes)`);
      db.run('UPDATE mcp_upload_files SET data = ?, received_at = ? WHERE token = ? AND data IS NULL', buf, now(), f.token);
      return { __raw: true as const, status: 201, headers: {}, body: '' };
    });

    router.get('/mcp', 'public', () => ({ __raw: true, status: 405, headers: { allow: 'POST', 'content-type': 'application/json' }, body: JSON.stringify({ error: "MCP: please use POST (Streamable HTTP, JSON)" }) }));
    router.delete('/mcp', 'public', () => ({ __raw: true, status: 405, headers: { allow: 'POST' }, body: '' }));
    router.post('/mcp', 'public', async (ctx) => {
      const auth = String(ctx.req.headers.authorization ?? '');
      const bearer = auth.match(/^Bearer\s+(.+)$/i)?.[1] ?? '';
      const caller = resolveCaller(bearer);
      if (!caller) {
        // The challenge points MCP clients to the OAuth metadata (when the OAuth module is there).
        const challenge: string = app.services.mcpChallenge?.(ctx, bearer ? 'invalid_token' : undefined) ?? 'Bearer realm="gohigh"';
        return { __raw: true, status: 401, headers: { 'content-type': 'application/json', 'www-authenticate': challenge }, body: JSON.stringify({ error: bearer ? "Key or token invalid or expired" : "Authorization: Bearer <key or OAuth token> is missing" }) };
      }
      const c = caller;
      const principal = c.principal ?? '';
      const relay = async (method: string, path: string, opts: { body?: unknown; location?: string } = {}, readToken = '') => {
        const location = c.agency ? opts.location : c.locationId;
        if (!c.agency && opts.location && opts.location !== c.locationId) throw new HttpError(403, "This key only applies to one sub-account");
        const r = await fetch(app.selfUrl + path, {
          method,
          headers: {
            authorization: `Bearer ${bearer}`,
            'x-pghl-via': 'mcp',
            ...(location ? { 'x-location-id': location } : {}),
            ...(readToken ? { 'x-pghl-read-tool': readToken } : {}),
            ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}),
          },
          body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        });
        const data = await r.json().catch(() => null);
        // An agency connection reaches every sub-account: a tool without location_id cannot know which one is meant.
        if (!r.ok && c.agency && !location && r.status === 400 && /^(?:Kein Sub-Account gewählt|No sub-account selected)/.test(String(data?.error ?? ''))) throw new HttpError(400, "location_id is missing; with agency access please give location_id (from ghl_list_projects)");
        if (!r.ok) throw new HttpError(r.status, data?.error ?? `HTTP ${r.status}`);
        return data;
      };
      c.api = (method, path, opts = {}) => relay(method, path, opts);

      // Compact mode (/mcp?tools=compact or header x-mcp-tools: compact): tools/list names only ghl_search and ghl_execute, so a client
      // spends a few hundred tokens of context instead of the whole catalogue; every tool stays reachable through ghl_execute.
      const compact = /^(compact|search)$/i.test(String(ctx.query.get('tools') ?? ctx.req.headers['x-mcp-tools'] ?? ''));
      const visibleTools = async () => [...tools(), ...(await callerTools(c))].filter((t) => c.agency || !t.agencyOnly);
      const toResult = (out: unknown) => {
        const textOut = JSON.stringify(out ?? { ok: true });
        const res: any = { content: [{ type: 'text', text: textOut.length > 60_000 ? `${textOut.slice(0, 60_000)}… (truncated – use filters or limits)` : textOut }], isError: false };
        if (out && typeof out === 'object' && !Array.isArray(out)) res.structuredContent = out;
        return res;
      };
      const errorResult = (e: unknown) => {
        const status = e instanceof HttpError ? ` (${e.status})` : '';
        return { content: [{ type: 'text', text: `Error${status}: ${(e as Error).message}` }], isError: true };
      };
      /** params: the whole tools/call params (inputResponses, requestState, _meta) – for ghl_execute the outer call's. */
      const callTool = async (name: string, rawArgs: unknown, params: any = {}): Promise<any> => {
        const own = tools().find((x) => x.name === name);
        const t = own ?? (name.startsWith('ext_') ? (await callerTools(c)).find((x) => x.name === name) : undefined);
        if (!t || (!c.agency && t.agencyOnly)) throw new RpcError(-32602, `Unknown tool: ${name.slice(0, 100)}${compact ? ' – search with ghl_search' : ''}`);
        let args: Json;
        try {
          args = normalizeArgs(t, rawArgs);
        } catch (e) {
          throw new RpcError(-32602, (e as Error).message);
        }
        checkArgs(t, args);
        // A connection for one sub-account cannot be pointed at another one (also by tools that leave location_id to the key).
        if (!c.agency && args.location_id !== undefined && args.location_id !== null && args.location_id !== '' && String(args.location_id) !== c.locationId)
          return errorResult(new HttpError(403, "This key only applies to one sub-account"));
        const rm = requestMeta(params);
        const can = clientCan(rm);

        // File Uploads: first call → upload targets, second call (requestState) → the staged bytes go into the arguments.
        if (own && t.fileArgs?.length) {
          const files = t.fileArgs.flatMap((a) => (isPlain(args[a]) ? [{ arg: a, f: args[a] as Json }] : []));
          const pending = files.filter((x) => Number(x.f.size) > 0 && x.f.data === undefined);
          if (pending.length) {
            if (!can.upload)
              throw new RpcError(ERR.missingCapability, 'This app cannot upload files to this connector, so the tool was not run. Alternatively, pass the file as Base64 in data.', { requiredCapabilities: { extensions: { [EXT.files]: { upload: {} } } } }, 400, true);
            for (const x of pending) if (Number(x.f.size) > maxFile(t, x.arg)) return { ...errorResult(new HttpError(413, `“${String(x.f.name ?? x.f.id).slice(0, 80)}” is too large (maximum ${Math.round(maxFile(t, x.arg) / 1024 / 1024)} MB)`)) };
            if (new Set(files.map((x) => String(x.f.id))).size !== files.length) return errorResult(new HttpError(400, 'Two files have the same ID'));
            const digest = argsDigest(t.name, args);
            if (params.requestState === undefined) {
              db.run('DELETE FROM mcp_uploads WHERE expires_at < ?', now());
              const up = { id: `up_${token(24)}`, principal, tool: t.name, digest, used: 0, created_at: now(), expires_at: new Date(Date.now() + UPLOAD_TTL_MS).toISOString() };
              db.insert('mcp_uploads', up);
              const base = originOf(ctx);
              const uploads = pending.map((x) => {
                const tok = token(32);
                db.insert('mcp_upload_files', { token: tok, upload_id: up.id, file_id: String(x.f.id), size: Number(x.f.size) });
                return { fileId: String(x.f.id), url: `${base}/mcp/uploads/${tok}`, headers: { 'Content-Type': 'application/octet-stream' }, credentials: 'include' };
              });
              return { resultType: 'upload_required', content: [], uploads, requestState: up.id };
            }
            const up = typeof params.requestState === 'string' ? db.get<any>('SELECT * FROM mcp_uploads WHERE id = ?', params.requestState) : null;
            if (!up || up.principal !== principal || up.expires_at < now() || up.used) throw new RpcError(-32602, 'requestState is invalid, expired, or already used');
            if (up.tool !== t.name || up.digest !== digest) throw new RpcError(-32602, 'The arguments do not match this upload');
            const staged = db.all<any>('SELECT file_id, size, data FROM mcp_upload_files WHERE upload_id = ?', up.id);
            for (const x of pending) {
              const s = staged.find((r) => r.file_id === String(x.f.id));
              const buf: Buffer | null = s?.data ? Buffer.from(s.data) : null;
              if (!buf || buf.length !== Number(x.f.size)) return errorResult(new HttpError(400, `File “${String(x.f.name ?? x.f.id).slice(0, 80)}” has not arrived in full`));
              const want = isPlain(x.f.digest) ? String(x.f.digest.value ?? '') : '';
              if (want && createHash('sha256').update(buf).digest('base64url') !== want.replace(/=+$/, '')) return errorResult(new HttpError(400, `Checksum for “${String(x.f.name ?? x.f.id).slice(0, 80)}” does not match`));
              args[x.arg] = { ...x.f, data: buf.toString('base64') };
            }
            if (!db.run('UPDATE mcp_uploads SET used = 1 WHERE id = ? AND used = 0', up.id).changes) throw new RpcError(-32602, 'requestState has already been used');
            try {
              return toResult(await t.run(c, args));
            } catch (e) {
              return errorResult(e);
            } finally {
              db.run('DELETE FROM mcp_uploads WHERE id = ?', up.id);
            }
          }
        }

        // Confirmation before sending, deleting, paying … (elicitation, form mode) – only for clients that can show it.
        // The answer comes with the retried call; requestState binds it to this caller, tool and arguments (HMAC, 10 minutes).
        const klass = t.klassFor ? t.klassFor(args) : classify(t);
        if (own && can.elicitForm && klass === 'sensitive' && !t.fileArgs?.length) {
          const digest = argsDigest(t.name, args);
          const st = openState(app.config.secret, params.requestState);
          const valid = !!st && st.k === 'confirm' && st.p === principal && st.t === t.name && st.d === digest;
          const ans = valid ? confirmAnswer(t.name, params.inputResponses) : 'missing';
          if (ans === 'no') return { content: [{ type: 'text', text: 'Not executed: the user declined or did not confirm.' }], isError: true };
          if (ans !== 'yes') return { resultType: 'input_required', inputRequests: { confirm: confirmRequest(t, args) }, requestState: sealState(app.config.secret, { p: principal, t: t.name, d: digest, k: 'confirm' }) };
        }

        const readToken = own && t.annotations.readOnlyHint ? token(16) : '';
        const runIt = async (fn: (call: Caller, a: Json) => Promise<unknown>) => {
          if (readToken) readToolTokens.add(readToken);
          try {
            return toResult(await fn(readToken ? { ...c, api: (method, path, opts = {}) => relay(method, path, opts, readToken) } : c, args));
          } catch (e) {
            return errorResult(e);
          } finally {
            if (readToken) readToolTokens.delete(readToken);
          }
        };
        // Long-running tools run as a task for clients that declare the Tasks extension.
        if (own && t.task && can.tasks) return startTask(c, t, () => runIt(t.task!));
        return runIt(t.run);
      };

      const discover = () =>
        complete({
          supportedVersions: SUPPORTED_VERSIONS,
          capabilities: { tools: { listChanged: false }, resources: {}, extensions: { [EXT.skills]: {}, [EXT.tasks]: {}, [EXT.files]: { upload: {} } } },
          _meta: { [META.serverInfo]: { name: 'gohigh', title: app.services.brandName?.() ?? 'HyperLevel', version: APP_VERSION } },
          instructions:
            'HyperLevel CRM: Each project is a sub-account (location_id); start with ghl_list_projects. The hyperlevel-basics and other skills explain common workflows. Write tools take effect immediately and are recorded in the audit log; the server asks for confirmation before sending, deleting, or charging.',
          ttlMs: 3_600_000,
          cacheScope: 'public',
        });

      const handleOne = async (msg: any): Promise<{ body: any; http?: number } | null> => {
        const isNotification = msg && msg.id === undefined;
        const rm = requestMeta(msg?.params);
        try {
          if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') throw new RpcError(-32600, 'Invalid JSON-RPC request');
          // Modern request (version in _meta): the version must be one we speak and the routing headers must match the body.
          if (rm.version) {
            if (!MODERN_VERSIONS.includes(rm.version)) throw new RpcError(ERR.unsupportedVersion, 'Unsupported protocol version', { supported: SUPPORTED_VERSIONS, requested: rm.version }, 400);
            const problem = headerProblem(ctx.req.headers as Record<string, unknown>, msg, rm.version);
            if (problem) throw new RpcError(ERR.headerMismatch, `Header mismatch: ${problem}`, undefined, 400);
          }
          let result: any;
          switch (msg.method) {
            case 'server/discover':
              result = discover();
              break;
            case 'initialize': {
              const wanted = msg.params?.protocolVersion;
              result = {
                protocolVersion: PROTOCOL_VERSIONS.includes(wanted) ? wanted : PROTOCOL_VERSIONS[0],
                capabilities: { tools: { listChanged: false }, resources: {}, extensions: { [EXT.skills]: {} } },
                serverInfo: { name: 'gohigh', title: app.services.brandName?.() ?? 'HyperLevel', version: APP_VERSION },
                instructions:
                  (compact ? 'Compact mode: Find the right tool with ghl_search (keywords, for example “create contact”) and call it with ghl_execute {tool, arguments}. ' : '') +
                  (c.agency
                    ? 'Agency CRM: Each project is a sub-account (location_id). Start with ghl_list_projects. Write tools take effect immediately and are recorded in the audit log. Social posts default to drafts; ghl_send_message sends a real message.'
                    : `Single sub-account CRM (location_id ${c.locationId}); this connection cannot access other sub-accounts. Start with ghl_list_projects. Write tools take effect immediately and are recorded in the audit log. Social posts default to drafts; ghl_send_message sends a real message.`),
              };
              break;
            }
            case 'ping':
              result = {};
              break;
            case 'tools/list':
              result = complete({ tools: compact ? COMPACT_TOOLS : (await visibleTools()).map(describe), ttlMs: 300_000, cacheScope: 'private' });
              break;
            case 'tools/call': {
              const name = msg.params?.name;
              if (typeof name !== 'string' || !name) throw new RpcError(-32602, 'Missing tool name (params.name)');
              if (name === 'ghl_search') {
                let a: Json;
                try {
                  a = normalizeArgs({ name, inputSchema: COMPACT_TOOLS[0].inputSchema }, msg.params?.arguments);
                } catch (e) {
                  throw new RpcError(-32602, (e as Error).message);
                }
                const out = searchTools(await visibleTools(), String(a.query ?? ''), Number(a.limit ?? 8));
                result = { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out, isError: false };
                break;
              }
              if (name === 'ghl_execute') {
                const a = msg.params?.arguments;
                if (!isPlain(a) || typeof a.tool !== 'string' || !a.tool) throw new RpcError(-32602, 'Missing "tool" parameter (name from ghl_search)');
                if (a.tool === 'ghl_execute' || a.tool === 'ghl_search') throw new RpcError(-32602, 'ghl_execute can only call feature tools');
                let inner: unknown = a.arguments ?? {};
                if (typeof inner === 'string') {
                  try {
                    inner = JSON.parse(inner);
                  } catch {
                    throw new RpcError(-32602, 'The "arguments" parameter must be an object');
                  }
                }
                result = await callTool(a.tool, inner, msg.params);
                break;
              }
              result = await callTool(name, msg.params?.arguments, msg.params);
              break;
            }
            // Skills over MCP: the catalogue, one entry, and the files through resources/read.
            case 'skills/list':
              result = complete({ skills: skillsFor(c).map(skillEntry), ttlMs: 300_000, cacheScope: 'private' });
              break;
            case 'skills/get': {
              const hit = findSkillFile(skillsFor(c), String(msg.params?.uri ?? ''));
              if (!hit || hit.file !== hit.skill.files[0]) throw new RpcError(-32602, 'Unknown skill');
              result = complete({ skill: skillEntry(hit.skill), ttlMs: 300_000, cacheScope: 'private' });
              break;
            }
            case 'resources/list':
              result = complete({
                resources: skillsFor(c).flatMap((s) => s.files.map((f) => ({ uri: f.uri, name: `${s.name}/${f.uri.split('/').slice(3).join('/')}`, mimeType: 'text/markdown' }))),
                ttlMs: 300_000,
                cacheScope: 'private',
              });
              break;
            case 'resources/templates/list':
              result = complete({ resourceTemplates: [], ttlMs: 300_000, cacheScope: 'public' });
              break;
            case 'resources/read': {
              const uri = String(msg.params?.uri ?? '');
              const hit = findSkillFile(skillsFor(c), uri);
              if (!hit) throw new RpcError(-32602, 'Resource not found');
              result = complete({ contents: [{ uri, mimeType: 'text/markdown', text: hit.file.text }], ttlMs: 300_000, cacheScope: 'private' });
              break;
            }
            // Tasks: state, input (none needed – confirmations happen before a task starts) and cooperative cancel.
            case 'tasks/get':
              result = complete(taskView(ownTask(c, msg.params?.taskId)));
              break;
            case 'tasks/update':
              ownTask(c, msg.params?.taskId);
              result = complete({});
              break;
            case 'tasks/cancel': {
              const r = ownTask(c, msg.params?.taskId);
              if (!TERMINAL.has(r.status)) db.run(`UPDATE mcp_tasks SET status = 'cancelled', status_message = 'Cancelled', updated_at = ? WHERE id = ? AND status = 'working'`, now(), r.id);
              result = complete({});
              break;
            }
            default:
              if (msg.method.startsWith('notifications/')) return null;
              throw new RpcError(-32601, `Method not supported: ${msg.method}`, undefined, rm.version ? 404 : undefined);
          }
          if (isNotification) return null;
          // Modern results always carry resultType (task, input_required and upload_required set their own).
          if (rm.version && result && typeof result === 'object' && !('resultType' in result)) result = complete(result);
          return { body: { jsonrpc: '2.0', id: msg.id, result } };
        } catch (e) {
          if (isNotification && !(e instanceof RpcError && e.bare)) return null;
          const code = e instanceof RpcError ? e.code : -32603;
          const error = { code, message: (e as Error).message, ...(e instanceof RpcError && e.data !== undefined ? { data: e.data } : {}) };
          const http = e instanceof RpcError && rm.version ? e.http : undefined;
          return { body: e instanceof RpcError && e.bare ? { error } : { jsonrpc: '2.0', id: msg?.id ?? null, error }, http };
        }
      };

      let payload: any;
      try {
        payload = JSON.parse(ctx.rawBody || 'null');
      } catch {
        return { __raw: true, status: 400, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) };
      }
      const batch = Array.isArray(payload);
      const results = (await Promise.all((batch ? payload : [payload]).map(handleOne))).filter((r): r is { body: any; http?: number } => r !== null);
      if (!results.length) return { __raw: true, status: 202, headers: {}, body: '' };
      const status = !batch && results[0].http ? results[0].http : 200;
      return { __raw: true, status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(batch ? results.map((r) => r.body) : results[0].body) };
    });
  },
};
