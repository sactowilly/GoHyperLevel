import type { App, Module } from '../core/app.js';
import type { Ctx } from '../core/http.js';
import { CATALOG, CATEGORIES, aggregate, type CatalogEntry, type ProbeResult } from '../services/integrations-catalog.js';
import { callRoute } from '../services/route-call.js';
import { postizConfig } from './social.js';

/**
 * Integrations catalogue with live status. Every probe reads an existing status endpoint
 * in-process (same rights as the viewer) – nothing calls an external API. A module that is not
 * installed shows "unavailable"; agency settings show "Agency" for client logins.
 */

export type Probe = (ctx: Ctx, loc: string) => Promise<ProbeResult> | ProbeResult;
const ok = (detail: string): ProbeResult => ({ status: 'ok', detail });
const partial = (detail: string): ProbeResult => ({ status: 'partial', detail });
const missing = (detail: string): ProbeResult => ({ status: 'missing', detail });
const info = (detail: string): ProbeResult => ({ status: 'info', detail });
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function probes(app: App) {
  const get = (ctx: Ctx, path: string, loc?: string) => callRoute(app, ctx, 'GET', path, {}, { locationId: loc });
  const hooks = (loc: string, source?: string) =>
    Number(app.db.get(`SELECT COUNT(*) n FROM rest_hooks WHERE location_id = ? AND status = 'active'${source ? ' AND source = ?' : ''}`, loc, ...(source ? [source] : []))?.n ?? 0);
  const viaApp = (source: string, name: string): Probe => (_ctx, loc) => {
    const n = hooks(loc, source);
    return n ? ok(`${plural(n, 'active trigger', 'active triggers')} via ${name}`) : info(`Ready – connect ${name} with an API key`);
  };

  const location: Record<string, Probe> = {
    stripe: async (ctx, loc) => {
      const r = await get(ctx, '/api/stripe', loc);
      if (!r.connected) return missing('No Stripe key');
      const who = `${r.account?.name || 'Connected'} · ${r.live ? 'Live' : 'Test mode'}`;
      return r.webhook_set ? ok(who) : partial(`${who} · Webhook secret missing`);
    },
    twilio: async (ctx, loc) => {
      const r = await get(ctx, '/api/telephony/settings', loc);
      if (r.ready) return ok(`Nummer ${r.effective_numbers?.[0] ?? ''}`.trim());
      const started = r.account_sid || r.auth_token_set || r.uses_sms_credentials;
      return started ? partial(`Missing: ${(r.missing ?? []).join(', ')}`) : missing('No Twilio credentials');
    },
    meta: async (ctx, loc) => {
      const r = await get(ctx, '/api/settings/meta', loc);
      const names: Record<string, string> = { whatsapp: 'WhatsApp', messenger: 'Messenger', instagram: 'Instagram' };
      const on = Object.keys(names).filter((k) => r[k]?.configured);
      if (on.length) return r.app_secret_set ? ok(on.map((k) => names[k]).join(', ')) : partial(`${on.map((k) => names[k]).join(', ')} · App secret missing (webhooks)`);
      return r.app_secret_set ? partial('App secret set – no channel connected yet') : missing('No channel connected');
    },
    email: async (ctx, loc) => {
      const l = await get(ctx, '/api/location', loc);
      const p = String(l.settings?.email?.provider ?? 'log');
      return p && p !== 'log' ? ok(`Sending via ${p.toUpperCase()}`) : missing('Log only – emails are not sent');
    },
    google_microsoft: async (ctx) => {
      const p = await get(ctx, '/api/oauth/providers');
      const apps = [p.google && 'Google', p.microsoft && 'Microsoft'].filter(Boolean) as string[];
      if (!apps.length) return missing('OAuth app missing (configure in Agency settings)');
      const conns = await get(ctx, '/api/me/calendar-connections').catch(() => null);
      const list = Array.isArray(conns) ? conns : (conns?.connections ?? []);
      return list.length ? ok(`${plural(list.length, 'calendar', 'calendars')} connected (${apps.join(', ')})`) : partial(`${apps.join(', ')} ready – no calendar connected yet`);
    },
    google_business: async (ctx, loc) => {
      const r = await get(ctx, '/api/google-reviews/business', loc);
      if (r.ready) return ok(r.location_title || 'Connected');
      if (r.connected) return partial(r.needs_reconnect ? 'Reconnect' : 'Choose a location');
      return missing(r.configured ? 'Not connected yet' : 'OAuth app missing (configure in Agency settings)');
    },
    anthropic: async (ctx, loc) => {
      const r = await get(ctx, '/api/ai/settings', loc);
      if (!r.key_set && r.key_source !== 'server') return missing('No Anthropic key');
      const src = r.key_set ? `Key ${r.key_hint ?? ''}`.trim() : 'Server key';
      return r.settings?.enabled ? ok(`${src} · Assistant on`) : partial(`${src} · Assistant off`);
    },
    mcp: async (ctx, loc) => {
      const keys = await get(ctx, '/api/api-keys', loc);
      return keys.length ? ok(plural(keys.length, 'API key', 'API keys')) : info('Ready – create an API key');
    },
    ads: async (ctx, loc) => {
      const list: any[] = await get(ctx, '/api/ads/accounts', loc);
      const on = list.filter((a) => a.connected).map((a) => (a.platform === 'meta' ? 'Meta Ads' : 'Google Ads'));
      return on.length ? ok(on.join(', ')) : missing('No ad account connected');
    },
    zapier: viaApp('zapier', 'Zapier'),
    make: viaApp('make', 'Make'),
    n8n: viaApp('n8n', 'n8n'),
    rest_hooks: (_ctx, loc) => {
      const n = hooks(loc);
      const off = Number(app.db.get(`SELECT COUNT(*) n FROM rest_hooks WHERE location_id = ? AND status = 'disabled'`, loc)?.n ?? 0);
      const failed = Number(app.db.get(`SELECT COUNT(*) n FROM rest_hook_deliveries WHERE location_id = ? AND status IN ('failed','gone') AND created_at >= ?`, loc, new Date(Date.now() - 7 * 864e5).toISOString())?.n ?? 0);
      if (off || failed) return partial(`${plural(n, 'active subscription', 'active subscriptions')}${off ? `, ${off} disabled` : ''}${failed ? `, ${failed} failed deliveries (7 days)` : ''}`);
      return n ? ok(plural(n, 'active subscription', 'active subscriptions')) : info('Ready – /api/hooks');
    },
    inbound_webhooks: (_ctx, loc) => {
      const n = Number(app.db.get(`SELECT COUNT(*) n FROM inbound_webhooks i JOIN workflows w ON w.id = i.workflow_id WHERE i.location_id = ? AND json_extract(w.trigger, '$.type') = 'webhook.received'`, loc)?.n ?? 0);
      return n ? ok(plural(n, 'workflow', 'workflows')) : info('Ready – add a “Webhook received” trigger');
    },
    hubspot: (_ctx, loc) => {
      const s = app.services.hubspotStatus?.(loc);
      if (!s) return info("Ready");
      return s.connected ? ok(`Portal ${s.portal_id}${s.last_import_at ? ' · imported' : ''}`) : info('Ready – enter a private app token');
    },
    ghl: () => info("Ready"),
  };

  const agency: Record<string, Probe> = {
    email: async (ctx) => {
      const list: any[] = await get(ctx, '/api/agency/mail-accounts');
      return list.length ? ok(plural(list.length, 'IMAP mailbox', 'IMAP mailboxes')) : missing('No IMAP mailbox');
    },
    google_microsoft: async (ctx) => {
      const r = await get(ctx, '/api/agency/oauth');
      const on = [r.google?.client_id && r.google?.secret_set && 'Google', r.microsoft?.client_id && r.microsoft?.secret_set && 'Microsoft'].filter(Boolean) as string[];
      return on.length ? ok(`OAuth app: ${on.join(', ')}`) : missing('No OAuth app configured');
    },
    mcp: async (ctx) => {
      const keys: any[] = await get(ctx, '/api/agency/api-keys');
      return keys.length ? ok(plural(keys.length, 'Agency key', 'Agency keys')) : info('Ready – create an Agency key');
    },
    norman: async (ctx) => {
      const keys: any[] = await get(ctx, '/api/agency/api-keys');
      let links = 0;
      try {
        links = Number(app.db.get(`SELECT COUNT(*) n FROM invoice_links WHERE provider = 'norman'`)?.n ?? 0);
      } catch {
        /* invoice links module missing */
      }
      if (links) return ok(`${plural(links, 'invoice', 'invoices')} linked`);
      return keys.length ? partial('Key set – no invoice linked yet') : missing('No Agency key for Norman');
    },
    todoist: async (ctx) => {
      const r = await get(ctx, '/api/agency/todoist');
      if (!r.token_set) return missing('No Todoist token');
      return r.enabled ? ok(r.account?.name ? `Account ${r.account.name}` : 'Sync on') : partial('Token set – sync off');
    },
    postiz: () => (postizConfig(app) ? ok('Postiz connected') : missing('No Postiz URL or key')),
    supabase: async (ctx) => {
      const r = await get(ctx, '/api/agency/supabase');
      if (!r.key_set || !r.url) return missing('No Supabase credentials');
      if (r.state?.error) return partial(`Error: ${String(r.state.error).slice(0, 80)}`);
      return r.enabled ? ok('Mirror is running') : partial('Disabled');
    },
  };
  return { location, agency };
}

async function run(p: Probe | undefined, ctx: Ctx, loc: string): Promise<ProbeResult | undefined> {
  if (!p) return undefined;
  try {
    return await p(ctx, loc);
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 404) return { status: 'unavailable', detail: 'Module not installed' };
    if (status === 403) return info('Configured by Agency');
    return { status: 'unavailable', detail: (e as Error).message.slice(0, 120) };
  }
}

const out = (e: CatalogEntry, r: ProbeResult) => ({ ...e, ...r });

/** Other modules add entries with their own probes: app.services.catalogExtra = [...(…), { entry, agency?, location? }]. */
export interface CatalogExtra {
  entry: CatalogEntry;
  agency?: Probe;
  location?: Probe;
}

export const integrationsCatalogModule: Module = {
  name: 'integrations-catalog',
  register(app) {
    const p = probes(app);
    const entries = (): CatalogEntry[] => {
      const extras: CatalogExtra[] = app.services.catalogExtra ?? [];
      for (const x of extras) {
        if (x.agency) p.agency[x.entry.key] = x.agency;
        if (x.location) p.location[x.entry.key] = x.location;
      }
      return [...CATALOG, ...extras.map((x) => x.entry)];
    };

    app.router.get('/api/integrations/catalog', 'location', async (ctx) => {
      const isAdmin = ctx.user?.role === 'admin';
      const items = [];
      for (const e of entries()) {
        const r = (await run(p.location[e.key], ctx, ctx.locationId)) ?? (isAdmin ? await run(p.agency[e.key], ctx, ctx.locationId) : undefined) ?? info('Configured by Agency');
        items.push(out(e, r));
      }
      return { scope: 'location', categories: CATEGORIES, items };
    });

    app.router.get('/api/agency/integrations/catalog', 'admin', async (ctx) => {
      const locs = app.db.all('SELECT id FROM locations ORDER BY name').map((l) => String(l.id));
      const items = [];
      for (const e of entries()) {
        const own = await run(p.agency[e.key], ctx, '');
        const perLocation = e.scope !== 'agency' && e.key !== 'google_microsoft' && p.location[e.key];
        let agg: ProbeResult | undefined;
        if (perLocation) {
          const results: ProbeResult[] = [];
          for (const l of locs) results.push((await run(p.location[e.key], ctx, l))!);
          agg = aggregate(results);
        }
        const r = own && agg ? { status: own.status === 'ok' || agg.status === 'ok' ? 'ok' : own.status, detail: `${own.detail} · ${agg.detail}` } : (own ?? agg ?? info("Ready"));
        items.push(out(e, r as ProbeResult));
      }
      return { scope: 'agency', categories: CATEGORIES, locations: locs.length, items };
    });
  },
};

