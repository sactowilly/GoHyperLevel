import type { Module } from '../core/app.js';
import type { Tool } from './mcp.js';

/**
 * Read-only MCP tools for SEPA (docs/sepa.md): mandates and collection/transfer runs. Thin relays onto the /api/sepa routes,
 * so rights and sub-account scope are the same as in the app. IBANs come back masked.
 */

const LOC = { location_id: { type: 'string', description: 'Sub-account/project ID (from ghl_list_projects)' } };
const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const TOOLS: Tool[] = [
  {
    name: 'ghl_sepa_mandates',
    title: 'List SEPA mandates',
    description:
      'SEPA direct debit mandates for the sub-account: contact, mandate reference, type (CORE/B2B, recurring/one-time), status (pending = awaiting online signature; active, suspended, revoked, expired, used, final), next sequence type (FRST/RCUR/OOFF/FNAL), masked IBAN, signature date, last use, and expiry (36 months without collection). Filter by status (including "ended"), contact_id, or q (search).',
    inputSchema: { type: 'object', properties: { ...LOC, status: { type: 'string', enum: ['pending', 'active', 'suspended', 'ended'] }, contact_id: { type: 'string' }, q: { type: 'string' } }, additionalProperties: false },
    annotations: RO,
    run: (call, a) => {
      const qs = new URLSearchParams();
      for (const k of ['status', 'contact_id', 'q']) if (a[k]) qs.set(k, String(a[k]));
      return call.api('GET', `/api/sepa/mandates${qs.size ? `?${qs}` : ''}`, { location: a.location_id });
    },
  },
  {
    name: 'ghl_sepa_runs',
    title: 'SEPA runs and pending collections',
    description:
      'Without run_id: overview (creditor ID configured, mandates, collectible invoices, submitted and returned collections) and recent runs (direct debit pain.008 / transfer pain.001) with status, due date, count, and total. With run_id: one run and all its items (invoice, amount, sequence type, status, return reason).',
    inputSchema: { type: 'object', properties: { ...LOC, run_id: { type: 'string' } }, additionalProperties: false },
    annotations: RO,
    run: async (call, a) => {
      if (a.run_id) return call.api('GET', `/api/sepa/runs/${encodeURIComponent(a.run_id)}`, { location: a.location_id });
      const [overview, runs] = await Promise.all([call.api('GET', '/api/sepa/overview', { location: a.location_id }), call.api('GET', '/api/sepa/runs?limit=20', { location: a.location_id })]);
      return { overview, runs };
    },
  },
];

export const sepaToolsModule: Module = {
  name: 'sepa-tools',
  register(app) {
    app.services.mcpTools = [...(app.services.mcpTools ?? []), ...TOOLS];
  },
};
