import type { Module } from '../core/app.js';
import { HttpError, bad, str, type Ctx } from '../core/http.js';
import { now } from '../core/util.js';
import { ymdInTz } from '../core/time.js';
import { boardData, denial } from '../services/boards-data.js';
import { cleanLine, type BoardSpec } from '../services/boards-model.js';
import { boardWidgets, type View } from '../services/boards-widgets.js';
import { FOCUS_SYSTEM, factsOf, focusPrompt, focusSchema, focusTypes, noInventedNumbers, parseFocusAnswer, sourceOf, validateTiles, type FocusContext, type ValidTile } from '../services/focus-compose.js';
import { planRules } from '../services/focus-rules.js';
import { callRoute } from '../services/route-call.js';
import { PURPOSES } from './ai-assistant.js';
import { UI_LOCALES } from './language.js';
import type { Tool } from './mcp.js';

/**
 * Focus mode: a question typed, spoken, or sent via MCP becomes an
 * ephemeral view made of Living Boards widgets: a short spoken-style sentence plus tiles, each with its data and where that data
 * comes from. The AI assistant (purpose "focus") only picks widgets and settings in a strict schema. Without a model, after
 * an invalid answer, or over the hourly limit, keyword rules produce the English view instead. Every tile is
 * checked against the widget catalogue and read through the caller's own API routes, pinned to the caller's sub-account – so
 * nothing is invented and nothing is shown the caller could not open on its page. Read only: no route here writes CRM data (an AI
 * call is logged in ai_calls like every other). Asking to send an email gets a note and the offer to continue in
 * the HyperLevel Agent. Docs: docs/living-boards.md#fokus-modus.
 */

/** AI questions per person and hour (like the board wishes); beyond that the rules answer. */
const HOURLY = 40;
/** Questions per person and minute, AI or not (a runaway agent loop must not keep the server busy). */
const PER_MINUTE = 40;
const MAX_TEXT = 1000;
const LANGUAGE = UI_LOCALES[0];

const obj = (props: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties: props, required, additionalProperties: false });

export const FOCUS_TOOLS: Tool[] = [
  {
    name: 'ghl_focus_view',
    title: 'Focus view from a question',
    description:
      'Answer a question such as “Open deals,” “Revenue this month,” “What is overdue?” or “Appointments today.” Returns a short English sentence with figures from the data (say) and Living Boards widgets (tiles) with live data and their sources. Reads only the named sub-account with the connection’s permissions. The action field describes a requested action. The tool never executes it. The AI assistant selects widgets when available, with deterministic rules as a fallback or when rules_only is set.',
    inputSchema: obj(
      {
        location_id: { type: 'string', description: 'Sub-account or project ID from ghl_list_projects' },
        question: { type: 'string', description: 'For example, “Open deals over €5,000” or “What is overdue today?”' },
        history: { type: 'array', items: { type: 'string' }, description: 'Earlier questions, oldest first, for follow-ups like “Only mine?”' },
        lang: { type: 'string', enum: UI_LOCALES, description: 'Output language (English)' },
        rules_only: { type: 'boolean', description: 'Use deterministic rules without consuming AI tokens' },
      },
      ['location_id', 'question'],
    ),
    annotations: { readOnlyHint: true, openWorldHint: false },
    // the inbox tile carries message previews: third-party text for the agent
    untrusted: true,
    run: async (call, a) => {
      const q = new URLSearchParams({ text: String(a.question) });
      if (a.rules_only) q.set('rules', '1');
      for (const h of (Array.isArray(a.history) ? a.history : []).slice(-4)) q.append('history', String(h));
      // GET: the same answer as POST /api/focus/ask, and a read for read-only keys and the agent's read-only tools
      const r = await call.api('GET', `/api/focus/ask?${q}`, { location: a.location_id });
      return {
        say: r.say,
        source: r.source,
        ...(r.note ? { note: r.note } : {}),
        action: r.action,
        tiles: (r.tiles as any[]).map((t) => ({ type: t.type, title: t.title, config: t.config, source: t.source, data: t.data?.view })),
        link: '/app/focus',
      };
    },
  },
];

export const focusModule: Module = {
  name: 'focus',
  register(app) {
    const { db, router } = app;
    Object.assign(PURPOSES, { focus: 'Focus mode' });
    app.services.mcpTools = [...(app.services.mcpTools ?? []), ...FOCUS_TOOLS];

    // --- limits per person -----------------------------------------------------------------------------------------------
    const hits = new Map<string, number[]>();
    const throttle = (ctx: Ctx) => {
      const key = ctx.user?.id ?? ctx.ip;
      const t = Date.now();
      const list = (hits.get(key) ?? []).filter((x) => t - x < 60_000);
      if (list.length >= PER_MINUTE) throw new HttpError(429, "Too many questions in a short time; please wait a minute");
      list.push(t);
      hits.set(key, list);
      if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((x) => t - x < 60_000)) hits.delete(k);
    };
    const aiUsed = (ctx: Ctx) => db.get<{ n: number }>("SELECT COUNT(*) AS n FROM ai_calls WHERE location_id = ? AND purpose = 'focus' AND user_id IS ? AND created_at > ?", ctx.locationId, ctx.user?.id ?? null, new Date(Date.now() - 3600_000).toISOString())!.n;
    /** null when a question would go to the model, else why not ('off' = no AI here, 'limit' = hourly limit reached). */
    const aiBlock = (ctx: Ctx): 'off' | 'limit' | null => {
      if (!app.services.aiRun) return 'off';
      const why = app.services.aiReady ? (app.services.aiReady(ctx.locationId) as string | null) : null;
      if (why) return 'off';
      return aiUsed(ctx) >= HOURLY ? 'limit' : null;
    };

    /** The ids of the caller's own data the model may name – each list read with the caller's rights; a missing area is left out. */
    const viewerContext = async (ctx: Ctx): Promise<FocusContext> => {
      const get = async (path: string): Promise<{ id: string; name: string }[]> => {
        try {
          const r = await callRoute(app, ctx, 'GET', path, {}, { quiet: true });
          const list = (Array.isArray(r) ? r : (r?.reports ?? [])) as any[];
          return list.map((x) => ({ id: String(x.id), name: String(x.name ?? '') }));
        } catch {
          return [];
        }
      };
      const [pipelines, calendars, projects, smart_lists, reports] = await Promise.all([get('/api/pipelines'), get('/api/calendars'), get('/api/pm/projects'), get('/api/smart-lists'), get('/api/reports/library')]);
      return { pipelines, calendars, projects, smart_lists, reports };
    };

    const read = (ctx: Ctx, src: Record<string, any>, query: boolean) => {
      const text = cleanLine(str(src.text, "Question", { required: true, max: MAX_TEXT }), MAX_TEXT);
      if (text.length < 2) throw bad("Please say briefly what you would like to know.");
      const rawHistory = query ? ctx.query.getAll('history') : Array.isArray(src.history) ? src.history : [];
      const history = rawHistory
        .filter((h: unknown) => typeof h === 'string')
        .map((h: string) => cleanLine(h, 200))
        .filter(Boolean)
        .slice(-4);
      const rulesOnly = query ? src.rules === '1' || src.rules === 'true' : src.rules_only === true;
      return { text, history, rulesOnly };
    };

    /** The question → the view: the model's plan or the rules', checked, then read for the caller. Never writes CRM data. */
    const answer = async (ctx: Ctx, input: { text: string; history: string[]; rulesOnly: boolean }) => {
      throttle(ctx);
      const reg = boardWidgets(app);
      const env = { app, locationId: ctx.locationId };
      let source: 'ai' | 'rules' = 'rules';
      let note: 'rules' | 'off' | 'limit' | 'error' | 'invalid' | null = input.rulesOnly ? 'rules' : aiBlock(ctx);
      let say = '';
      let action: string | null = null;
      let plan: ValidTile[] = [];
      if (!note) {
        try {
          const tz = app.location(ctx.locationId)?.timezone || 'Europe/Berlin';
          const types = focusTypes(reg);
          const prompt = focusPrompt({ today: ymdInTz(new Date(), tz), tz, person: ctx.user?.name ?? 'Unknown', lang: LANGUAGE, catalogue: types.map((d) => reg.describe(d)), context: await viewerContext(ctx), history: input.history, request: input.text });
          const system = FOCUS_SYSTEM.replace('{brand}', String(app.services.brandName?.() ?? 'HyperLevel')).replace('{lang}', 'English');
          const r = await app.services.aiRun({ locationId: ctx.locationId, purpose: 'focus', user: prompt, system: [{ text: system }], schema: focusSchema(types.map((d) => d.type)), maxTokens: 1500, timeoutMs: 45_000, userId: ctx.user?.id ?? null });
          const a = parseFocusAnswer(String(r?.text ?? ''));
          const checked = a ? validateTiles(a.tiles, reg, env, input.text, { fromModel: true }).tiles : [];
          const wants = a ? cleanLine(a.action, 300) : '';
          if (a && (checked.length || wants)) {
            source = 'ai';
            plan = checked;
            action = wants ? input.text : null;
            // the model knows no data: a sentence with a number the person did not say is not used
            const s = cleanLine(a.say, 300);
            say = s && noInventedNumbers(s, input.text) ? s : '';
          } else note = 'invalid';
        } catch {
          note = 'error';
        }
      }
      if (source === 'rules') {
        const p = planRules(input.text, LANGUAGE, input.history);
        plan = validateTiles(p.tiles, reg, env, input.text).tiles;
        say = p.say;
        action = p.action;
      }
      // Read every tile as the caller, in the caller's sub-account (the same reader as a board's data).
      const spec: BoardSpec = { v: 1, widgets: plan.map((x, i) => ({ id: `wfocus${i + 1}`, type: x.type, title: x.title, config: x.config, layout: { lg: { x: 0, y: 0, w: x.w, h: x.h } } })) };
      const data = await boardData(app, ctx, spec, reg);
      const tiles = plan
        .map((x, i) => {
          const id = spec.widgets[i].id;
          const def = reg.get(x.type)!;
          const d = data[id];
          const view = d?.view as View | undefined;
          return { id, type: x.type, title: x.title || view?.title || def.label, config: x.config, w: x.w, h: x.h, optional: !!x.optional, source: sourceOf(def, x.config, view, LANGUAGE), data: d };
        })
        // the general overview leaves out what the caller may not see; an explicit question keeps the locked card (it says why)
        .filter((x) => !(x.optional && x.data?.view?.kind === 'locked'))
        .map(({ optional: _o, ...x }) => x);
      if (!say) say = 'Here is what I found.';
      const facts = factsOf(tiles.map((x) => ({ type: x.type, title: x.title, config: x.config, view: x.data?.view as View | undefined })), LANGUAGE);
      if (facts.length) say = `${say.replace(/[.!?…]?$/, '.')} ${facts.join(', ')}.`;
      return { say, source, note, action, tiles, at: now() };
    };

    router.get('/api/focus/status', 'location', (ctx) => {
      const block = aiBlock(ctx);
      const why = block === 'off' ? ((app.services.aiReady?.(ctx.locationId) as string | null) ?? 'The AI assistant is not available.') : block === 'limit' ? `You have reached the hourly limit of ${HOURLY} AI questions. Focus will use deterministic rules until the limit resets.` : null;
      return { ai: !block, reason: why, hourly: HOURLY, used: aiUsed(ctx), can_save: !denial(app, ctx, '/api/boards') };
    });

    router.post('/api/focus/ask', 'location', async (ctx) => {
      // a question changes nothing: no write hooks, no audit entry (an AI call is logged in ai_calls)
      ctx.skipAfterWrite = true;
      return answer(ctx, read(ctx, ctx.body ?? {}, false));
    });
    // The same read for agents and read-only keys (MCP ghl_focus_view): GET /api/focus/ask?text=…&history=…&rules=1
    router.get('/api/focus/ask', 'location', async (ctx) => answer(ctx, read(ctx, Object.fromEntries(ctx.query.entries()), true)));
  },
};
