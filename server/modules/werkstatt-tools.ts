import type { Module } from '../core/app.js';
import { HttpError } from '../core/http.js';
import { NAMES, ROUTES } from '../services/werkstatt/names.js';
import { loadPolicy, mayBuild } from '../services/werkstatt/policy.js';
import type { Tool } from './mcp.js';

/**
 * MCP tools for the Workshop and Marketplace (also the HyperLevel Agent's tools, which uses every MCP tool):
 * list and install plugins, build from a wish, ask for the status, change a plugin, discard it, and – for admins –
 * the lifecycle (approve, review, publish, roll back, switch off). They are thin relays onto the REST routes, so
 * the same policy, model gate, approval, budget and consent rules apply as in the app.
 *
 * In the agent chat the results become cards (web/src/werkstatt/ChatCards.tsx): the plan with a confirm button, live
 * progress, an inline sandboxed preview with Open / Request a change / Delete, and the diff of a new version. The
 * cards read the order themselves (`build_id`), so a tool result only has to say which order it is about. The agent
 * never confirms a plan by itself: the card's button is the person's click.
 */

const LOC = { location_id: { type: 'string', description: 'Sub-account/project ID (from ghl_list_projects)' } };
const obj = (props: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const enc = (s: unknown) => encodeURIComponent(String(s));
const buildLink = (id: string) => `${ROUTES.werkstatt}/${id}`;
const pluginLink = (id: string) => `${ROUTES.werkstatt}/plugins/${id}`;

/** Polls an order until it leaves the given states (at most `seconds`), the way a person would refresh the page. */
async function waitFor(call: Parameters<Tool['run']>[0], id: string, location: string | undefined, states: string[], seconds: number): Promise<any> {
  let b: any;
  for (let i = 0; i < Math.max(1, Math.round(seconds / 2)); i++) {
    b = await call.api('GET', `/api/werkstatt/builds/${enc(id)}`, { location });
    if (!states.includes(b.status)) return b;
    await sleep(2000);
  }
  return b;
}

/** What the model and the chat card need to know about an order (never more than the order page shows). */
const planOf = (id: string, b: any) => ({
  build_id: id,
  link: buildLink(id),
  status: b.status,
  stage: b.stage_label,
  title: b.plan?.title ?? b.title,
  summary: b.plan?.summary,
  steps: (b.plan?.steps ?? []).map((s: any) => s.title),
  notes: b.plan?.notes,
  permissions: [...(b.plan?.scopes ?? []).map((s: any) => `${s.key} (${s.label})`), ...(b.plan?.areas ?? []).map((x: string) => `Area ${x}`)],
  estimated_cost_usd: b.plan?.estimate?.typical_usd ?? 0,
  model: b.plan?.ai?.model ?? b.plan?.estimate?.model,
  denkstufe: b.plan?.ai?.effort?.label,
  model_gate: b.plan?.model_gate?.ok === false ? b.plan.model_gate.message : undefined,
  budget: b.budget,
  missing_areas: b.plan?.missing_areas,
  needs_approval: b.status === 'planned' ? undefined : b.needs_approval,
});

const TOOLS: Tool[] = [
  {
    name: 'ghl_list_plugins',
    title: 'List plugins',
    description: `List ${NAMES.plugins} installed in this sub-account (scope "installed", default) or available in the ${NAMES.marktplatz} (scope "marktplatz", with query/category). Shows name, version, requested permissions, rating, installs, and status. Use this before building a plugin; one may already exist.`,
    inputSchema: obj({ ...LOC, scope: { type: 'string', enum: ['installed', 'marktplatz'] }, query: { type: 'string' }, category: { type: 'string' } }),
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (call, a) => {
      if (a.scope === 'marktplatz') {
        const q = new URLSearchParams({ ...(a.query ? { q: String(a.query) } : {}), ...(a.category ? { category: String(a.category) } : {}) }).toString();
        const r = await call.api('GET', `/api/marktplatz${q ? `?${q}` : ''}`, { location: a.location_id });
        return { plugins: r.plugins.map((p: any) => ({ id: p.id, name: p.name, description: p.description, category: p.category_label, version: p.version, rating: p.rating, reviews: p.reviews, installs: p.installs, risk: p.risk, permissions: p.scopes.map((s: any) => `${s.key} (${s.label})`), installed: p.installed, update_available: p.update_available })) };
      }
      const r = await call.api('GET', '/api/plugins', { location: a.location_id });
      return { plugins: r.plugins.map((p: any) => ({ id: p.id, name: p.name, version: p.version, scope: p.scope, status: p.status, active_here: p.active_here, permissions: p.scopes.map((s: any) => s.key), killed_reason: p.killed_reason || undefined, link: pluginLink(p.id) })) };
    },
  },
  {
    name: 'ghl_install_plugin',
    title: 'Install a plugin',
    description: `Install a plugin from the ${NAMES.marktplatz} for this sub-account (scope "location", default) or only for the user (scope "private"). Without accept_permissions, this tool only shows the requested permissions. Show them to the user and call it again with accept_permissions: true if they agree. The user needs the "Settings" permission to install for the whole sub-account.`,
    inputSchema: obj({ ...LOC, plugin_id: { type: 'string' }, scope: { type: 'string', enum: ['location', 'private'] }, accept_permissions: { type: 'boolean', description: 'The user reviewed and accepted the requested permissions.' } }, ['plugin_id']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    run: async (call, a) => {
      const id = enc(a.plugin_id);
      const p = await call.api('GET', `/api/marktplatz/${id}`, { location: a.location_id });
      const permissions = p.scopes.map((s: any) => ({ key: s.key, label: s.label, hint: s.hint, risk: s.risk }));
      if (!a.accept_permissions) return { needs_consent: true, plugin: p.name, version: p.version, description: p.description, risk: p.risk, permissions, hint: 'Show the permissions to the user and call this tool again with accept_permissions: true if they agree.' };
      const r = await call.api('POST', `/api/marktplatz/${id}/install`, { location: a.location_id, body: { consent: permissions.map((s: any) => s.key), scope: a.scope === 'private' ? 'private' : 'location' } });
      return { installed: r.installed, plugin: r.name, scope: r.installed_scope, version: r.version };
    },
  },
  {
    name: 'ghl_build_from_wish',
    title: 'Aus Wunsch bauen lassen',
    description: `Build a user request in ${NAMES.werkstatt} (wish_id from ghl_list_wishes or free-form text). The AI analyzes it and returns a plan: Stage 1, “${NAMES.stage1}” (no code: automations, fields, objects, reports, agents, templates, and forms) or Stage 2, “${NAMES.stage2}” (an isolated plugin). The user sees a chat card with the plan, permissions, costs, model, and reasoning effort, and approves it with one click. The card then shows progress and a preview. Only create a plan; do not set confirm. Build only when confirm: true AND accept_permissions: true, after the user explicitly says “yes, build it” in chat instead of using the card. Follow the build policy, minimum model, admin approval, and sub-account monthly budget. With wait: false, return immediately while the card updates live.`,
    inputSchema: obj({ ...LOC, wish_id: { type: 'string' }, text: { type: 'string', description: 'Describe the request in one or two sentences (when there is no wish_id).' }, build_id: { type: 'string', description: 'An already planned build that needs confirmation.' }, confirm: { type: 'boolean' }, accept_permissions: { type: 'boolean' }, wait: { type: 'boolean', description: 'Wait for the plan (default: yes, up to about 100 seconds).' } }),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    // Planning only spends a few cents and builds nothing; confirming a build is the sensitive step.
    klassFor: (a) => (a.confirm ? 'sensitive' : 'write'),
    run: async (call, a) => {
      let id = String(a.build_id ?? '');
      if (!id) {
        if (!a.wish_id && !a.text) throw new HttpError(400, "wish_id or text is missing.");
        const b = await call.api('POST', '/api/werkstatt/builds', { location: a.location_id, body: { wish_id: a.wish_id, text: a.text } });
        id = b.id;
          if (a.wait === false) return { build_id: id, link: buildLink(id), status: 'planning', hint: 'Analysis is running. The plan will appear in the card. Check later with ghl_plugin_status (build_id).' };
      }
      // The AI analyses in the background; wait for the plan (at most about 100 seconds).
      const b = await waitFor(call, id, a.location_id, ['planning'], 100);
      if (b.status === 'planning') return { build_id: id, link: buildLink(id), status: 'planning', hint: 'Analysis is still running. The plan will appear in the card; check later with ghl_plugin_status (build_id).' };
      if (b.status === 'failed') return { build_id: id, link: buildLink(id), status: 'failed', error: b.error };
      const plan = planOf(id, b);
      if (b.status !== 'planned' || !a.confirm) return { ...plan, hint: b.status === 'planned' ? 'The user sees the plan in a card and can confirm it there. Confirm it yourself only if they explicitly say “yes, build it” in chat: set build_id, confirm: true, and accept_permissions: true.' : undefined };
      if (!a.accept_permissions) throw new HttpError(400, "accept_permissions: true is missing; the user must accept the plan's permissions.");
      const c = await call.api('POST', `/api/werkstatt/builds/${enc(id)}/confirm`, { location: a.location_id, body: { accept_scopes: b.plan.scopes.map((s: any) => s.key), accept_areas: b.plan.areas } });
      return { ...plan, status: c.status, status_label: c.status_label, hint: c.status === 'awaiting_approval' ? 'An admin must approve the build. The card shows “Awaiting approval.”' : 'The build is running. The card shows live progress; check its status with ghl_plugin_status (build_id).' };
    },
  },
  {
    name: 'ghl_change_plugin',
    title: 'Request a plugin change',
    description: `Update a user's plugin as requested (“Request a change”): the AI writes and checks a new version and enables it for private plugins that do not add permissions. The old version remains available and can be restored. The result summarizes the diff, including permission, interface, and server-logic changes. Use it when the user asks to change one of their plugins (for example, “make the colors darker” or “also show the company”). The same build policy, minimum model, approval, and budget rules apply. With wait: false, return immediately while the card shows progress.`,
    inputSchema: obj({ ...LOC, plugin_id: { type: 'string' }, feedback: { type: 'string', description: 'What should change? Be specific in one to three sentences.' }, wait: { type: 'boolean' } }, ['plugin_id', 'feedback']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    run: async (call, a) => {
      const pid = String(a.plugin_id);
      const b0 = await call.api('POST', `/api/werkstatt/plugins/${enc(pid)}/change`, { location: a.location_id, body: { feedback: a.feedback } });
      const id = String(b0.id);
      const base = { build_id: id, plugin_id: pid, link: buildLink(id) };
      if (b0.status === 'awaiting_approval') return { ...base, status: 'awaiting_approval', hint: 'An admin must approve the change. The card shows “Awaiting approval.”' };
      if (a.wait === false) return { ...base, status: b0.status, hint: 'The change is being built. The card shows live progress.' };
      const b = await waitFor(call, id, a.location_id, ['building', 'planning'], 100);
      if (b.status === 'failed') return { ...base, status: 'failed', error: b.error };
      if (b.status !== 'done') return { ...base, status: b.status, hint: 'The change is still being built. The card shows progress; check later with ghl_plugin_status (build_id).' };
      const d = b.plan?.diff;
      return { ...base, status: 'done', version: d?.to, previous_version: d?.from, diff: d?.summary ?? [], new_permissions: b.plan?.new_scopes ?? [], needs_activation: (b.plan?.new_scopes ?? []).length > 0, model: b.ai?.model, denkstufe: b.ai?.label, hint: (b.plan?.new_scopes ?? []).length ? 'The new version requests additional permissions. The user must approve them in the plugin and activate it.' : 'The new version is active, and the previous version remains available in the version list for rollback. Summarize the change to the user in two sentences.' };
    },
  },
  {
    name: 'ghl_discard_plugin',
    title: 'Delete a plugin',
    description: `Permanently deletes a user's plugin, including its versions and stored data. Records created by the plugin remain. Do this only when explicitly requested (“delete it”). To restore a previous version, use ghl_plugin_admin (rollback) or the version list instead.`,
    inputSchema: obj({ ...LOC, plugin_id: { type: 'string' } }, ['plugin_id']),
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    run: async (call, a) => {
      const r = await call.api('DELETE', `/api/plugins/${enc(a.plugin_id)}`, { location: a.location_id });
      return { discarded: !!r?.ok, plugin_id: a.plugin_id };
    },
  },
  {
    name: 'ghl_plugin_status',
    title: 'Plugin or build status',
    description: `Get the status of a ${NAMES.werkstatt} build (build_id: status, progress, log, cost, errors, created plugin, model and reasoning effort, plus a change summary) or a plugin (plugin_id: version, permissions, whether it is active or disabled, versions with review results, and health). Without an ID, return this sub-account's recent builds.`,
    inputSchema: obj({ ...LOC, build_id: { type: 'string' }, plugin_id: { type: 'string' } }),
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (call, a) => {
      if (a.build_id) {
        const b = await call.api('GET', `/api/werkstatt/builds/${enc(a.build_id)}`, { location: a.location_id });
        return { build_id: b.id, link: buildLink(b.id), id: b.id, status: b.status_label, stage: b.stage_label, title: b.title, progress: b.progress?.label || undefined, error: b.error || undefined, plugin_id: b.plugin_id || undefined, cost_usd: b.cost_usd, model: b.ai?.model || undefined, denkstufe: b.ai?.label || undefined, diff: b.plan?.diff?.summary, created: b.created.map((c: any) => `${c.block}: ${c.name}${c.undone ? ' (undone)' : ''}`), log: b.log.slice(-8).map((l: any) => l.text) };
      }
      if (a.plugin_id) {
        const p = await call.api('GET', `/api/plugins/${enc(a.plugin_id)}`, { location: a.location_id });
        const mark = (ok: boolean | null) => (ok === null ? '–' : ok ? '✓' : '✗');
        return {
          plugin_id: p.id,
          link: pluginLink(p.id),
          id: p.id,
          name: p.name,
          version: p.version,
          scope: p.scope,
          status: p.status,
          active_here: p.active_here,
          killed_reason: p.killed_reason || undefined,
          permissions: p.scopes.map((s: any) => s.key),
          versions: p.versions.map((v: any) => `${v.version}${v.active ? ' (active)' : ''} – ${v.status}${v.badges ? ` · static ${mark(v.badges.static)}, tests ${mark(v.badges.tests)}, review ${v.badges.review ? v.badges.review.verdict : '–'}${v.badges.second_opinion ? `, second opinion ${v.badges.second_opinion.verdict}` : ''}${v.badges.model ? ` · ${v.badges.model}, reasoning effort ${v.badges.effort}` : ''}` : ''}`),
          health: p.health,
        };
      }
      const list = await call.api('GET', '/api/werkstatt/builds', { location: a.location_id });
      return { builds: list.slice(0, 10).map((b: any) => ({ build_id: b.id, id: b.id, link: buildLink(b.id), title: b.title, stage: b.stage_label, status: b.status_label, plugin_id: b.plugin_id || undefined })) };
    },
  },
  {
    name: 'ghl_plugin_overview',
    title: 'Workshop overview (admin)',
    description: `For admins: builds awaiting approval and all plugins with health, review, and Marketplace status. Start here before approving, publishing, or rolling back anything with ghl_plugin_admin.`,
    inputSchema: obj({ ...LOC }),
    annotations: { readOnlyHint: true, openWorldHint: false },
    agencyOnly: true,
    run: async (call, a) => {
      const [agency, plugins] = await Promise.all([call.api('GET', '/api/werkstatt/agency', { location: a.location_id }), call.api('GET', '/api/marktplatz/admin/plugins', { location: a.location_id })]);
      return {
        awaiting_approval: agency.builds.filter((b: any) => b.status === 'awaiting_approval').map((b: any) => ({ build_id: b.id, link: buildLink(b.id), title: b.title, stage: b.stage_label, by: b.user, location: b.location, estimated_cost_usd: b.est_cost_usd })),
        plugins: plugins.plugins.slice(0, 40).map((p: any) => ({ plugin_id: p.id, link: pluginLink(p.id), name: p.name, version: p.version, scope: p.scope, status: p.status, owner: p.owner, installs: p.health?.installs, errors_24h: p.health?.errors_24h, avg_ms_24h: p.health?.avg_ms_24h, review: p.review ? `${p.review.verdict} (${p.review.model})` : undefined, marktplatz_version: p.market_version || undefined, killed_reason: p.killed_reason || undefined })),
      };
    },
  },
  {
    name: 'ghl_plugin_admin',
    title: 'Manage plugins (admin)',
    description: `For admins: manage a plugin or build lifecycle. Actions: approve_build / reject_build (approve or reject a build with build_id and note), review (security review with a top model), second_opinion (a second review from another top model; Pro), publish (publish to the ${NAMES.marktplatz}; requires review_id AND approve: true; set accept_warnings when the review has warnings), unpublish, rollback (restore the previous version or version_id; re-enable a disabled plugin), disable (disable with a reason), enable, scope (private | location | agency), core_proposal (propose a core feature as a GitHub issue). Always ask the user explicitly before approving, publishing, or disabling anything, and share the review result first.`,
    inputSchema: obj(
      {
        ...LOC,
        action: { type: 'string', enum: ['approve_build', 'reject_build', 'review', 'second_opinion', 'publish', 'unpublish', 'rollback', 'disable', 'enable', 'scope', 'core_proposal'] },
        plugin_id: { type: 'string' },
        build_id: { type: 'string' },
        review_id: { type: 'string', description: 'The review that supports publishing (result from review).' },
        version_id: { type: 'string' },
        approve: { type: 'boolean', description: 'The user explicitly approved publication.' },
        accept_warnings: { type: 'boolean', description: 'The user has read the review warnings.' },
        note: { type: 'string' },
        reason: { type: 'string' },
        scope: { type: 'string', enum: ['private', 'location', 'agency'] },
        agent: { type: 'string', enum: ['codex', 'claude'] },
      },
      ['action'],
    ),
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    agencyOnly: true,
    run: async (call, a) => {
      const loc = a.location_id;
      const need = (k: string) => {
        if (!a[k]) throw new HttpError(400, `${k} is missing.`);
        return enc(a[k]);
      };
      const brief = (r: any) => ({ build_id: r.id, link: buildLink(r.id), status: r.status_label ?? r.status, title: r.title });
      const review = (r: any) => ({ review_id: r.id, kind: r.kind, verdict: r.verdict, summary: r.summary, model: r.model, denkstufe: r.effort?.label, failed_checks: (r.checks ?? []).filter((c: any) => !c.ok).map((c: any) => `${c.label}: ${c.note}`) });
      switch (a.action) {
        case 'approve_build':
          return brief(await call.api('POST', `/api/werkstatt/builds/${need('build_id')}/approve`, { location: loc, body: { note: a.note } }));
        case 'reject_build':
          return brief(await call.api('POST', `/api/werkstatt/builds/${need('build_id')}/reject`, { location: loc, body: { note: a.note } }));
        case 'review':
          return { link: pluginLink(String(a.plugin_id)), ...review(await call.api('POST', `/api/marktplatz/${need('plugin_id')}/security-review`, { location: loc, body: { version_id: a.version_id } })) };
        case 'second_opinion': {
          const r = await call.api('POST', `/api/marktplatz/${need('plugin_id')}/second-opinion`, { location: loc, body: { version_id: a.version_id } });
          return { link: pluginLink(String(a.plugin_id)), ...review(r.second_opinion), first_review: r.review ? review(r.review) : undefined, comparison: r.comparison };
        }
        case 'publish': {
          if (!a.review_id) throw new HttpError(400, "review_id is missing; have it checked with the action “review” first.");
          const r = await call.api('POST', `/api/marktplatz/${need('plugin_id')}/publish`, { location: loc, body: { review_id: a.review_id, approve: a.approve === true, accept_warnings: a.accept_warnings === true } });
          return { published: true, plugin_id: r.id, name: r.name, version: r.version, link: `${ROUTES.marktplatz}/${r.id}` };
        }
        case 'unpublish':
          await call.api('POST', `/api/marktplatz/${need('plugin_id')}/unpublish`, { location: loc });
          return { unpublished: true, plugin_id: a.plugin_id, link: pluginLink(String(a.plugin_id)) };
        case 'rollback': {
          const r = await call.api('POST', `/api/plugins/${need('plugin_id')}/rollback`, { location: loc, body: { version_id: a.version_id } });
          return { rolled_back: true, from: r.from, to: r.to, revived: r.revived, unpublished: r.unpublished, plugin_id: a.plugin_id, link: pluginLink(String(a.plugin_id)) };
        }
        case 'disable':
          await call.api('POST', `/api/plugins/${need('plugin_id')}/kill`, { location: loc, body: { reason: a.reason } });
          return { disabled: true, plugin_id: a.plugin_id, link: pluginLink(String(a.plugin_id)) };
        case 'enable':
          await call.api('POST', `/api/plugins/${need('plugin_id')}/revive`, { location: loc });
          return { enabled: true, plugin_id: a.plugin_id, link: pluginLink(String(a.plugin_id)) };
        case 'scope': {
          const r = await call.api('POST', `/api/plugins/${need('plugin_id')}/scope`, { location: loc, body: { scope: a.scope } });
          return { plugin_id: r.id, scope: r.scope, link: pluginLink(r.id) };
        }
        case 'core_proposal': {
          const r = await call.api('POST', `/api/werkstatt/plugins/${need('plugin_id')}/core-proposal`, { location: loc, body: { agent: a.agent } });
          return { proposal_id: r.id, status: r.status, title: r.title, issue_url: r.issue_url || undefined, issue_error: r.issue_error || undefined, hint: r.issue_error ? 'The issue was not created (see the error above). The specification is saved and can be resubmitted under Workshop → Core features.' : 'Nothing is released automatically: CI, human review, and a feature flag are required first.' };
        }
        default:
          throw new HttpError(400, "Unknown action.");
      }
    },
  },
];

/** The tools whose results the agent chat shows as cards (web/src/werkstatt/ChatCards.tsx knows the same names). */
export const WERKSTATT_TOOL_NAMES = TOOLS.map((t) => t.name);

export const werkstattToolsModule: Module = {
  name: 'werkstatt-tools',
  register(app) {
    app.services.mcpTools = [...(app.services.mcpTools ?? []), ...TOOLS];
    // The HyperLevel Agent offers a build when a request is not covered – only to people who may build.
    app.services.agentPromptExtras = [
      ...(app.services.agentPromptExtras ?? []),
      (i: { user: any; locationId: string; automatic: boolean }) => {
        if (i.automatic || !mayBuild(loadPolicy(app), i.user, i.locationId).ok) return '';
        const admin = i.user?.role === 'admin';
        return [
          `# ${NAMES.plugins} (${NAMES.werkstatt})`,
          `If the user requests functionality that your tools and existing features cannot provide (for example, a deal traffic light or birthday reminders), first call ghl_list_plugins (scope "marktplatz") to check whether ${NAMES.marktplatz} has a suitable plugin, then suggest ghl_install_plugin.`,
          'If there is no suitable plugin, call ghl_build_from_wish to create a plan only; do not set confirm. The user sees and approves the plan in a chat card, including what will be built, permissions, costs, model, and reasoning effort. Never approve the plan yourself. The user can use the card button or explicitly say “yes, build it” in chat. Then write one brief sentence; the card shows the plan, progress, and preview.',
          'If the user requests a change to an existing plugin, call ghl_change_plugin and summarize the diff in two sentences. The previous version remains available and can be restored.',
          'If a tool requires a higher-tier minimum model, say so and point to Settings → AI providers → Workshop. Do not build a substitute.',
          ...(admin ? ['As an admin, you can also manage plugin lifecycles: ghl_plugin_overview shows pending approvals and plugin health; ghl_plugin_admin approves, rejects, requests review, publishes, rolls back, or disables plugins. Ask explicitly before each action and state the review result first. Nothing is published automatically.'] : []),
        ].join('\n');
      },
    ];
  },
};
