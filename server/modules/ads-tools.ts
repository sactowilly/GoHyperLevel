import type { Module } from '../core/app.js';
import { parseJson } from '../core/db.js';
import { HttpError, bad, notFound, str } from '../core/http.js';
import { bodyLocation, callRoute } from '../services/mobile.js';
import { CTA_LABEL, GOALS, KINDS } from '../services/ads-manager.js';
import type { Caller } from './mcp.js';

/**
 * MCP tools of the ads manager (HyperLevel Agent, Claude, ChatGPT, Codex), the AI copy suggestions of the wizard and the
 * native app's endpoints. Tools are thin relays onto the REST routes, so rights, limits and the audit log apply.
 * Safety: creating is always paused; pausing is free; switching on and budget changes never run from here – they
 * leave an approval that a person decides on in the app (services/ads-ops.ts `spend`).
 */

const obj = (props: Record<string, any>, required: string[] = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
const LOC = { location_id: { type: 'string', description: 'Sub-account or project ID (from ghl_list_projects)' } };
const q = (params: Record<string, unknown>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') s.set(k, String(v));
  const out = s.toString();
  return out ? `?${out}` : '';
};
const cents = (v: unknown) => (v === undefined || v === null || v === '' ? undefined : Math.round(Number(v) * 100));

const TOOLS = [
  {
    name: 'ghl_ads_accounts',
    title: 'Ad accounts (Meta and Google)',
    description:
      'Connected ad accounts for a sub-account (Meta Ads, Google Ads): account, currency, Facebook page, pixel, whether the account can be managed, daily limit, custom audiences (from Smart Lists), lead forms, and pending approvals. Credentials are never returned. The result includes the IDs required by ghl_ads_create_campaign.',
    inputSchema: obj({ ...LOC }, ['location_id']),
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (call: Caller, a: any) => {
      const [conns, audiences, forms, approvals] = await Promise.all([
        call.api('GET', '/api/ads/connections', { location: a.location_id }),
        call.api('GET', '/api/ads/audiences', { location: a.location_id }),
        call.api('GET', '/api/ads/leadforms', { location: a.location_id }),
        call.api('GET', '/api/ads/approvals', { location: a.location_id }),
      ]);
      const pick = (c: any) => ({ connected: c.connected, can_manage: c.can_manage, account: c.account, page: c.page, pixel_id: c.pixel_id, lead_ads: c.lead_ads, via: c.via, token_expires_at: c.token_expires_at, last_error: c.last_error });
      return {
        meta: pick(conns.meta),
        google: pick(conns.google),
        max_daily_budget_cents: conns.settings.max_daily_budget_cents,
        audiences: (audiences as any[]).map((x) => ({ id: x.id, platform: x.platform, kind: x.kind, name: x.name, status: x.status, size_sent: x.sent })),
        lead_forms: (forms as any[]).map((x) => ({ id: x.id, name: x.name })),
        pending_approvals: (approvals as any[]).map((x) => ({ id: x.id, summary: x.summary, requested_via: x.requested_via })),
      };
    },
  },
  {
    name: 'ghl_ads_create_campaign',
    title: 'Create ad campaign (paused)',
    description:
      'Creates a draft campaign for Meta (Facebook/Instagram) or Google Ads and returns a review with settings, warnings, and errors. Campaigns are always created PAUSED and will not spend money. With publish_paused=true, a reviewed campaign is also created paused on the platform; only a person can activate it (ghl_ads_update_status creates an approval request). Amounts use the account currency (for example, 20 = €20). For Meta, goal=leads with kind=lead_form requires lead_form_id; website ads need an image (media_upload_ids from the media library). For Google, kind=search needs keywords, at least three headlines of at most 30 characters, and at least two descriptions of at most 90 characters; pmax is also supported.',
    inputSchema: obj(
      {
        ...LOC,
        platform: { type: 'string', enum: ['meta', 'google'] },
        name: { type: 'string' },
        goal: { type: 'string', enum: [...GOALS], description: 'leads, traffic, conversions, or reach (reach is Meta only)' },
        kind: { type: 'string', enum: [...KINDS], description: 'Meta: website | lead_form · Google: search | pmax' },
        daily_budget: { type: 'number', description: 'Daily budget in the account currency' },
        lifetime_budget: { type: 'number', description: 'Lifetime budget (requires end_date)' },
        start_date: { type: 'string', description: 'YYYY-MM-DD; blank starts when the campaign is activated' },
        end_date: { type: 'string' },
        countries: { type: 'array', items: { type: 'string' }, description: 'Meta country codes, for example ["US","CA"]' },
        locations: { type: 'array', items: { type: 'object' }, description: 'Locations [{type: country|region|city|zip|geo, key, name, country?, radius?}]. Use keys from the app audience search; Google uses type=geo with a Geo Target ID.' },
        age_min: { type: 'integer' },
        age_max: { type: 'integer' },
        genders: { type: 'array', items: { type: 'string', enum: ['male', 'female'] } },
        interests: { type: 'array', items: { type: 'object' }, description: 'Meta interests [{id, name}]' },
        audience_ids: { type: 'array', items: { type: 'string' }, description: 'IDs of custom audiences (ghl_ads_accounts → audiences)' },
        keywords: { type: 'array', items: { type: 'object' }, description: 'Google: [{text, match: BROAD|PHRASE|EXACT}]' },
        negative_keywords: { type: 'array', items: { type: 'string' } },
        languages: { type: 'array', items: { type: 'string' }, description: 'Google language codes, for example ["en"]' },
        primary_text: { type: 'string', description: 'Meta primary text' },
        headline: { type: 'string', description: 'Meta headline' },
        description: { type: 'string' },
        cta: { type: 'string', enum: Object.keys(CTA_LABEL) },
        funnel_id: { type: 'string', description: 'Destination: funnel (UTM parameters are added automatically)' },
        page_id: { type: 'string', description: 'Funnel page ID (blank uses the first page)' },
        url: { type: 'string', description: 'Or a destination URL (https)' },
        media_upload_ids: { type: 'array', items: { type: 'string' }, description: 'Images/videos from the media library (GET /api/uploads)' },
        headlines: { type: 'array', items: { type: 'string' } },
        long_headlines: { type: 'array', items: { type: 'string' } },
        descriptions: { type: 'array', items: { type: 'string' } },
        business_name: { type: 'string' },
        lead_form_id: { type: 'string', description: 'Lead form (ghl_ads_accounts → lead_forms)' },
        conversion_event: { type: 'string', description: 'Meta: PURCHASE, LEAD …' },
        publish_paused: { type: 'boolean', description: 'true = also create the campaign paused on the platform' },
      },
      ['location_id', 'platform', 'name', 'goal'],
    ),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    run: async (call: Caller, a: any) => {
      const daily = cents(a.daily_budget);
      const life = cents(a.lifetime_budget);
      if (!daily && !life) throw new HttpError(400, "Give daily_budget or lifetime_budget");
      const spec = {
        platform: a.platform,
        name: a.name,
        goal: a.goal,
        kind: a.kind,
        budget: daily ? { type: 'daily', amount_cents: daily } : { type: 'lifetime', amount_cents: life },
        schedule: { start: a.start_date, end: a.end_date },
        audience: { countries: a.countries, locations: a.locations, age_min: a.age_min, age_max: a.age_max, genders: a.genders, interests: a.interests, audience_ids: a.audience_ids, keywords: a.keywords, negative_keywords: a.negative_keywords, languages: a.languages },
        creative: {
          primary_text: a.primary_text,
          headline: a.headline,
          description: a.description,
          cta: a.cta,
          link: { funnel_id: a.funnel_id, page_id: a.page_id, url: a.url },
          media: (a.media_upload_ids ?? []).map((u: string) => ({ upload_id: u })),
          headlines: a.headlines,
          long_headlines: a.long_headlines,
          descriptions: a.descriptions,
          business_name: a.business_name,
        },
        lead_form_id: a.lead_form_id,
        conversion_event: a.conversion_event,
      };
      const draft = await call.api('POST', '/api/ads/campaigns', { location: a.location_id, body: { spec } });
      const rv = await call.api('GET', `/api/ads/campaigns/${draft.id}/review`, { location: a.location_id });
      const result: Record<string, any> = { campaign_id: draft.id, status: draft.status, ready: rv.ready, errors: rv.errors, warnings: rv.warnings, review: rv.rows, note: rv.note };
      if (a.publish_paused === true) {
        if (!rv.ready) {
          result.published = false;
          result.message = 'Not published: fix the errors first. The draft is saved; edit it in the app or retry this request.';
        } else {
          const done = await call.api('POST', `/api/ads/campaigns/${draft.id}/publish`, { location: a.location_id, body: { review_hash: rv.hash } });
          Object.assign(result, { status: done.status, published: true, remote_id: done.remote_id, message: done.message });
        }
      } else result.message = 'Draft saved. Review and publish it paused in the app under Ads, or retry with publish_paused=true.';
      return result;
    },
  },
  {
    name: 'ghl_ads_update_status',
    title: 'Pause or activate campaign',
    description:
      'Pauses a campaign immediately or requests activation. Activation spends money and is NEVER applied directly: it creates an approval that a person must confirm in the app (Ads → Approvals). campaign_id is an ID from ghl_ads_insights (id or campaign_ref).',
    inputSchema: obj({ ...LOC, campaign_id: { type: 'string', description: 'HyperLevel ID or campaign_ref such as "meta:12345"' }, status: { type: 'string', enum: ['paused', 'active'] } }, ['location_id', 'campaign_id', 'status']),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    run: (call: Caller, a: any) => call.api('POST', `/api/ads/campaigns/${encodeURIComponent(a.campaign_id)}/status`, { location: a.location_id, body: { status: a.status } }),
  },
  {
    name: 'ghl_ads_update_budget',
    title: 'Change budget (approval required)',
    description:
      'Requests a campaign budget change (amount in the account currency, for example 35 = €35). It is NEVER applied directly: an approval is created for a person to confirm in the app (Ads → Approvals). The sub-account daily limit applies.',
    inputSchema: obj({ ...LOC, campaign_id: { type: 'string' }, daily_budget: { type: 'number' }, lifetime_budget: { type: 'number' } }, ['location_id', 'campaign_id']),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    run: (call: Caller, a: any) => {
      const daily = cents(a.daily_budget);
      const life = cents(a.lifetime_budget);
      if (!daily && !life) throw new HttpError(400, "Give daily_budget or lifetime_budget");
      return call.api('POST', `/api/ads/campaigns/${encodeURIComponent(a.campaign_id)}/budget`, { location: a.location_id, body: { amount_cents: daily ?? life, type: daily ? 'daily' : 'lifetime' } });
    },
  },
  {
    name: 'ghl_ads_insights',
    title: 'Ad campaign insights',
    description: 'Campaign metrics for a date range (YYYY-MM-DD, defaults to 30 days): status, budget, spend, clicks, CTR, leads reported by the platform and CRM, cost per lead, revenue, and ROAS. Includes IDs for ghl_ads_update_status and ghl_ads_update_budget.',
    inputSchema: obj({ ...LOC, from: { type: 'string' }, to: { type: 'string' }, platform: { type: 'string', enum: ['meta', 'google'] }, model: { type: 'string', enum: ['first', 'last'], description: 'Attribute leads to the first or last contact' } }, ['location_id']),
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: (call: Caller, a: any) => call.api('GET', `/api/ads/insights${q({ from: a.from, to: a.to, platform: a.platform, model: a.model })}`, { location: a.location_id }),
  },
];

const COPY_SYSTEM = [
  'Write English ad copy for paid campaigns on Meta and Google.',
  'Be specific and honest. Do not make exaggerated or medical claims, refer to the reader’s personal attributes (health, finances, or origin), use all-caps shouting, or use more than one exclamation mark.',
  'Strictly follow character limits. Give each variation a different angle (benefit, problem, proof, offer, or urgency).',
].join(' ');

export const adsToolsModule: Module = {
  name: 'ads-tools',
  register(app) {
    const { router } = app;
    app.services.mcpTools = [...(app.services.mcpTools ?? []), ...TOOLS];

    // --- AI suggestions for the wizard ---------------------------------------------------------------------------
    const pageText = (locationId: string, funnelId: string, pageId: string) => {
      const f = app.db.get('SELECT id, name FROM funnels WHERE id = ? AND location_id = ?', funnelId, locationId);
      if (!f) return '';
      const p = pageId ? app.db.get('SELECT * FROM funnel_pages WHERE id = ? AND funnel_id = ?', pageId, f.id) : app.db.get('SELECT * FROM funnel_pages WHERE funnel_id = ? ORDER BY position, created_at LIMIT 1', f.id);
      const blocks: any[] = p ? parseJson({ ...p }, ['blocks']).blocks : [];
      const parts: string[] = [`Funnel: ${f.name}`, p ? `Page: ${p.name}` : ''];
      for (const b of Array.isArray(blocks) ? blocks : []) {
        for (const k of ['title', 'headline', 'subtitle', 'text', 'body', 'cta', 'label']) if (typeof b?.[k] === 'string' && b[k].trim()) parts.push(String(b[k]).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300));
        if (Array.isArray(b?.items)) for (const it of b.items.slice(0, 6)) if (typeof it?.title === 'string') parts.push(it.title.slice(0, 120));
      }
      return parts.filter(Boolean).join('\n').slice(0, 2500);
    };

    const fit = (list: unknown, max: number, count: number, min = 1) => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const x of Array.isArray(list) ? list : []) {
        const t = String(x ?? '').replace(/\s+/g, ' ').trim();
        if (t.length < min || t.length > max || seen.has(t.toLowerCase())) continue;
        seen.add(t.toLowerCase());
        out.push(t);
        if (out.length >= count) break;
      }
      return out;
    };

    router.post('/api/ads/suggest', 'location', async (ctx) => {
      if (!app.services.aiRun) throw new HttpError(409, "The AI assistant is not available");
      const b = ctx.body ?? {};
      const platform = b.platform === 'google' ? 'google' : 'meta';
      const goal = (GOALS as readonly string[]).includes(b.goal) ? b.goal : 'leads';
      const brief = str(b.brief, "Description", { max: 1500 });
      const page = b.funnel_id ? pageText(ctx.locationId, String(b.funnel_id), String(b.page_id ?? '')) : '';
      if (!brief && !page) throw bad("Please briefly describe what is being advertised, or choose a funnel page");
      const count = Math.min(Math.max(Math.round(Number(b.count ?? 5)) || 5, 1), 8);
      const meta = platform === 'meta';
      const schema = meta
        ? { type: 'object', properties: { primary_texts: { type: 'array', items: { type: 'string' } }, headlines: { type: 'array', items: { type: 'string' } }, descriptions: { type: 'array', items: { type: 'string' } } }, required: ['primary_texts', 'headlines', 'descriptions'], additionalProperties: false }
        : { type: 'object', properties: { headlines: { type: 'array', items: { type: 'string' } }, long_headlines: { type: 'array', items: { type: 'string' } }, descriptions: { type: 'array', items: { type: 'string' } }, keywords: { type: 'array', items: { type: 'string' } }, negative_keywords: { type: 'array', items: { type: 'string' } } }, required: ['headlines', 'descriptions', 'keywords'], additionalProperties: false };
      const limits = meta
        ? `Meta (Facebook/Instagram), goal ${goal}. Return ${count} primary texts (up to 125 characters), ${count} headlines (up to 40 characters), and ${count} descriptions (up to 30 characters).`
        : `Google Ads Search, goal ${goal}. Return 10 headlines (up to 30 characters), 3 long headlines (up to 90 characters), 4 descriptions (up to 90 characters), 12 relevant search keywords (without quotation marks), and 8 negative keywords.`;
      const user = [COPY_SYSTEM, limits, brief ? `What is being advertised:\n${brief}` : '', page ? `Landing page content:\n${page}` : ''].filter(Boolean).join('\n\n');
      const r = await app.services.aiRun({ locationId: ctx.locationId, purpose: 'ads_copy', user, schema, maxTokens: 1800, userId: ctx.user?.id ?? null, timeoutMs: 90_000 });
      let j: any = {};
      try {
        j = JSON.parse(r.text);
      } catch {
        throw new HttpError(502, "The AI did not return usable suggestions; please try again");
      }
      return meta
        ? { primary_texts: fit(j.primary_texts, 125, count), headlines: fit(j.headlines, 40, count), descriptions: fit(j.descriptions, 30, count) }
        : { headlines: fit(j.headlines, 30, 15, 3), long_headlines: fit(j.long_headlines, 90, 5, 5), descriptions: fit(j.descriptions, 90, 4, 10), keywords: fit(j.keywords, 80, 20), negative_keywords: fit(j.negative_keywords, 80, 10) };
    });

    // --- native app (bearer ghm_…): relays onto the routes ------------------------------------------------------------
    const loc = (ctx: any) => bodyLocation(app, ctx, ctx.query.get('location') ?? ctx.body?.location_id);

    router.get('/api/mobile/ads', 'user', async (ctx) => {
      const l = loc(ctx);
      const r = await callRoute(app, ctx, 'GET', '/api/ads/campaigns', { locationId: l.id });
      return {
        location_id: l.id,
        approvals_pending: r.approvals_pending,
        totals: r.totals ? { spend_cents: r.totals.spend_cents, clicks: r.totals.clicks, crm_leads: r.totals.crm_leads, cpl_cents: r.totals.cpl_cents } : null,
        campaigns: r.campaigns.filter((c: any) => c.id === null || c.status !== 'draft').map((c: any) => ({ ref: c.id ?? `${c.platform}:${c.remote_id}`, platform: c.platform, name: c.name, status: c.status, budget_cents: c.budget_cents, budget_type: c.budget_type, currency: c.currency, spend_cents: c.metrics?.spend_cents ?? 0, clicks: c.metrics?.clicks ?? 0, crm_leads: c.metrics?.crm_leads ?? 0, cpl_cents: c.metrics?.cpl_cents ?? null })),
      };
    });
    router.post('/api/mobile/ads/:ref/status', 'user', async (ctx) => {
      ctx.skipAfterWrite = true;
      const l = loc(ctx);
      return callRoute(app, ctx, 'POST', `/api/ads/campaigns/${encodeURIComponent(ctx.params.ref)}/status`, { locationId: l.id, body: { status: ctx.body?.status, confirm: ctx.body?.confirm === true } });
    });
    router.get('/api/mobile/ads/approvals', 'user', async (ctx) => callRoute(app, ctx, 'GET', '/api/ads/approvals', { locationId: loc(ctx).id }));
    router.post('/api/mobile/ads/approvals/:id/:decision', 'user', async (ctx) => {
      ctx.skipAfterWrite = true;
      if (ctx.params.decision !== 'approve' && ctx.params.decision !== 'reject') throw notFound();
      return callRoute(app, ctx, 'POST', `/api/ads/approvals/${encodeURIComponent(ctx.params.id)}/${ctx.params.decision}`, { locationId: loc(ctx).id, body: {} });
    });

  },
};
