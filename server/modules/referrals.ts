import type { Module } from '../core/app.js';
import { bad, type RawResult } from '../core/http.js';
import { now } from '../core/util.js';
import type { Tool } from './mcp.js';

/**
 * Provider sign-up links ("Create account") next to every place where HyperLevel asks for a third-party
 * key or account. A link may be a referral (partner) link of the maintainer – always labelled in
 * the UI, and replaceable or switchable off by every self-hoster:
 *
 *   1. Agency → Partner links (agency_settings key `referrals`: { enabled, links: { id: url | "" } },
 *      "" = plain sign-up link)
 *   2. env PGHL_REFERRALS (JSON map { id: url | "" })
 *   3. REFERRAL_DEFAULTS below
 *   4. the provider's plain sign-up URL
 *
 * PGHL_REFERRALS_DISABLED=1 or `enabled: false` → plain sign-up links only. Only https URLs count.
 * Clicks go through /go/:provider (302 to the resolved URL, counted per provider – no personal data);
 * only catalogue ids redirect, and only to their resolved URL, so it is no open redirect.
 * Docs: docs/referrals.md.
 */

export interface ReferralProvider {
  id: string;
  name: string;
  category: string;
  /** Plain sign-up page without any referral code; null = none known (only a configured link is shown). */
  signup: string | null;
}

const P = (id: string, name: string, category: string, signup: string | null): ReferralProvider => ({ id, name, category, signup });

export const REFERRAL_CATEGORIES = ['AI models', 'AI media', 'Data & research', 'Automation', 'Email', 'SMS & telephony', 'Channels', 'Payments & finance', 'Hosting & data', 'Productivity', 'Marketing & analytics'] as const;

/** Every provider HyperLevel (or a feature branch) asks the user to connect. Ids are stable – UI and links use them. */
export const REFERRAL_PROVIDERS: ReferralProvider[] = [
  // AI models (KI-Assistent, BYOK presets of the agent)
  P('openai', 'OpenAI', 'AI models', 'https://platform.openai.com/signup'),
  P('anthropic', 'Anthropic (Claude)', 'AI models', 'https://console.anthropic.com/'),
  P('gemini', 'Google Gemini (AI Studio)', 'AI models', 'https://aistudio.google.com/apikey'),
  P('openrouter', 'OpenRouter', 'AI models', 'https://openrouter.ai/'),
  P('groq', 'Groq', 'AI models', 'https://console.groq.com/'),
  P('deepseek', 'DeepSeek', 'AI models', 'https://platform.deepseek.com/'),
  P('mistral', 'Mistral AI', 'AI models', 'https://console.mistral.ai/'),
  P('xai', 'xAI (Grok)', 'AI models', 'https://console.x.ai/'),
  P('together', 'Together AI', 'AI models', 'https://api.together.ai/'),
  P('fireworks', 'Fireworks AI', 'AI models', 'https://fireworks.ai/'),
  P('perplexity', 'Perplexity API', 'AI models', 'https://www.perplexity.ai/settings/api'),
  P('cerebras', 'Cerebras', 'AI models', 'https://cloud.cerebras.ai/'),
  P('huggingface', 'Hugging Face', 'AI models', 'https://huggingface.co/join'),
  P('requesty', 'Requesty', 'AI models', 'https://app.requesty.ai/sign-up'),
  P('vercel', 'Vercel AI Gateway', 'AI models', 'https://vercel.com/ai-gateway'),
  P('nebius', 'Nebius Token Factory', 'AI models', 'https://tokenfactory.nebius.com/'),
  P('novita', 'Novita AI', 'AI models', 'https://novita.ai/'),
  P('hyperbolic', 'Hyperbolic', 'AI models', 'https://app.hyperbolic.ai/'),
  P('sambanova', 'SambaNova Cloud', 'AI models', 'https://cloud.sambanova.ai/'),
  P('featherless', 'Featherless', 'AI models', 'https://featherless.ai/register'),
  P('venice', 'Venice', 'AI models', 'https://venice.ai/'),
  P('moonshot', 'Moonshot AI (Kimi)', 'AI models', 'https://platform.kimi.ai/console/api-keys'),
  P('zai', 'Zhipu GLM (Z.ai)', 'AI models', 'https://z.ai/model-api'),
  P('qwen', 'Alibaba Qwen (Model Studio)', 'AI models', 'https://modelstudio.console.alibabacloud.com/'),
  P('minimax', 'MiniMax', 'AI models', 'https://platform.minimax.io/'),
  P('cohere', 'Cohere', 'AI models', 'https://dashboard.cohere.com/welcome/register'),
  P('ai21', 'AI21 (Jamba)', 'AI models', 'https://docs.ai21.com/docs/create-api-key'),
  P('ionos', 'IONOS AI Model Hub (EU-Hosting)', 'AI models', 'https://cloud.ionos.com/'),
  P('stackit', 'STACKIT AI Model Serving (EU-Hosting)', 'AI models', 'https://portal.stackit.cloud/'),
  P('ovh', 'OVHcloud AI Endpoints (EU-Hosting)', 'AI models', 'https://www.ovhcloud.com/en/public-cloud/ai-endpoints/'),
  P('scaleway', 'Scaleway Generative APIs (EU-Hosting)', 'AI models', 'https://console.scaleway.com/register'),
  P('ollama', 'Ollama (local)', 'AI models', null),
  // AI media (images, video, voice)
  P('kie', 'kie.ai', 'AI media', 'https://kie.ai/'),
  P('fal', 'fal.ai', 'AI media', 'https://fal.ai/dashboard'),
  P('replicate', 'Replicate', 'AI media', 'https://replicate.com/signin'),
  P('elevenlabs', 'ElevenLabs', 'AI media', 'https://elevenlabs.io/app/sign-up'),
  P('stability', 'Stability AI', 'AI media', 'https://platform.stability.ai/'),
  P('runway', 'Runway', 'AI media', 'https://dev.runwayml.com/'),
  P('luma', 'Luma AI', 'AI media', 'https://lumalabs.ai/api'),
  // Data & research
  P('monid', 'Monid', 'Data & research', null),
  P('exa', 'Exa', 'Data & research', 'https://dashboard.exa.ai/'),
  // Automation
  P('composio', 'Composio', 'Automation', 'https://platform.composio.dev/'),
  P('zapier', 'Zapier', 'Automation', 'https://zapier.com/sign-up'),
  P('make', 'Make', 'Automation', 'https://www.make.com/en/register'),
  P('n8n', 'n8n Cloud', 'Automation', 'https://app.n8n.cloud/register'),
  P('nango', 'Nango', 'Automation', 'https://app.nango.dev/signup'),
  // Email
  P('resend', 'Resend', 'Email', 'https://resend.com/signup'),
  P('postmark', 'Postmark', 'Email', 'https://account.postmarkapp.com/sign_up'),
  P('brevo', 'Brevo', 'Email', 'https://onboarding.brevo.com/account/register'),
  P('mailgun', 'Mailgun', 'Email', 'https://signup.mailgun.com/new/signup'),
  P('aws_ses', 'Amazon SES (AWS)', 'Email', 'https://portal.aws.amazon.com/billing/signup'),
  // SMS & telephony
  P('twilio', 'Twilio', 'SMS & telephony', 'https://www.twilio.com/try-twilio'),
  P('seven', 'seven.io', 'SMS & telephony', 'https://app.seven.io/signup'),
  P('vonage', 'Vonage', 'SMS & telephony', 'https://dashboard.nexmo.com/sign-up'),
  P('plivo', 'Plivo', 'SMS & telephony', 'https://console.plivo.com/accounts/register/'),
  P('bird', 'Bird (MessageBird)', 'SMS & telephony', 'https://bird.com/'),
  // Channels (developer portals)
  P('telegram', 'Telegram (BotFather)', "Channels", 'https://t.me/BotFather'),
  P('discord', 'Discord Developer Portal', "Channels", 'https://discord.com/developers/applications'),
  P('slack', 'Slack API', "Channels", 'https://api.slack.com/apps'),
  P('meta', 'Meta for Developers', "Channels", 'https://developers.facebook.com/'),
  // Payments & finance
  P('stripe', 'Stripe', 'Payments & finance', 'https://dashboard.stripe.com/register'),
  P('norman', 'Norman Finance', 'Payments & finance', 'https://norman.finance/'),
  // Hosting & data
  P('hostinger', 'Hostinger', 'Hosting & data', 'https://www.hostinger.com/vps-hosting'),
  P('hetzner', 'Hetzner', 'Hosting & data', 'https://accounts.hetzner.com/signUp'),
  P('supabase', 'Supabase', 'Hosting & data', 'https://supabase.com/dashboard/sign-up'),
  P('lovable', 'Lovable', 'Hosting & data', 'https://lovable.dev/'),
  P('google_cloud', 'Google Cloud', 'Hosting & data', 'https://console.cloud.google.com/'),
  P('cloudflare', 'Cloudflare', 'Hosting & data', 'https://dash.cloudflare.com/sign-up'),
  P('sentry', 'Sentry', 'Hosting & data', 'https://sentry.io/signup/'),
  // Productivity
  P('todoist', 'Todoist', 'Productivity', 'https://todoist.com/auth/signup'),
  P('notion', 'Notion', 'Productivity', 'https://www.notion.so/signup'),
  P('google_workspace', 'Google Workspace', 'Productivity', 'https://workspace.google.com/'),
  P('microsoft365', 'Microsoft 365', 'Productivity', 'https://www.microsoft.com/microsoft-365/business'),
  P('calendly', 'Calendly', 'Productivity', 'https://calendly.com/signup'),
  P('canva', 'Canva', 'Productivity', 'https://www.canva.com/signup'),
  P('github', 'GitHub', 'Productivity', 'https://github.com/signup'),
  P('linear', 'Linear', 'Productivity', 'https://linear.app/signup'),
  P('atlassian', 'Atlassian (Jira & Confluence)', 'Productivity', 'https://www.atlassian.com/try'),
  // Marketing & analytics
  P('postiz', 'Postiz', 'Marketing & analytics', 'https://postiz.com/'),
  P('posthog', 'PostHog', 'Marketing & analytics', 'https://app.posthog.com/signup'),
  P('bitly', 'Bitly', 'Marketing & analytics', 'https://bitly.com/a/sign_up'),
];

/**
 * ═══ MAINTAINER'S PARTNER LINKS ═══════════════════════════════════════════════════════════════
 * Referral links of the HyperLevel maintainer. Clicking one supports the development of HyperLevel and
 * changes nothing for the person signing up. Empty = the plain sign-up link is used.
 * Self-hosters: replace them under Agency → Partner links, with PGHL_REFERRALS, or switch all of
 * them off with PGHL_REFERRALS_DISABLED=1 (see docs/referrals.md). Only https URLs are used.
 * ═════════════════════════════════════════════════════════════════════════════════════════════
 */
export const REFERRAL_DEFAULTS: Readonly<Record<string, string>> = Object.freeze({
  // AI models
  openai: '',
  anthropic: '',
  gemini: '',
  openrouter: '',
  groq: '',
  deepseek: '',
  mistral: '',
  xai: '',
  together: '',
  fireworks: '',
  perplexity: '',
  cerebras: '',
  huggingface: '',
  requesty: '',
  vercel: '',
  nebius: '',
  novita: '',
  hyperbolic: '',
  sambanova: '',
  featherless: '',
  venice: '',
  moonshot: '',
  zai: '',
  qwen: '',
  minimax: '',
  cohere: '',
  ai21: '',
  ionos: '',
  stackit: '',
  ovh: '',
  scaleway: '',
  // AI media
  kie: '',
  fal: '',
  replicate: '',
  elevenlabs: '',
  stability: '',
  runway: '',
  luma: '',
  // data & research
  monid: '',
  exa: '',
  // automation
  composio: '',
  zapier: '',
  make: '',
  n8n: '',
  nango: '',
  // email
  resend: '',
  postmark: '',
  brevo: '',
  mailgun: '',
  aws_ses: '',
  // SMS & telephony
  twilio: '',
  seven: '',
  vonage: '',
  plivo: '',
  bird: '',
  // payments & finance
  stripe: '',
  norman: '',
  // hosting & data
  hostinger: '',
  hetzner: '',
  supabase: '',
  lovable: '',
  google_cloud: '',
  cloudflare: '',
  sentry: '',
  // productivity
  todoist: '',
  notion: '',
  google_workspace: '',
  microsoft365: '',
  calendly: '',
  canva: '',
  github: '',
  linear: '',
  atlassian: '',
  // marketing & analytics
  postiz: '',
  posthog: '',
  bitly: '',
});

const BY_ID = new Map(REFERRAL_PROVIDERS.map((p) => [p.id, p]));
export const referralProvider = (id: unknown): ReferralProvider | undefined => (typeof id === 'string' ? BY_ID.get(id) : undefined);

const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/i;

/** The URL as https link (normalised), or null: no other schemes, no credentials, no IPs or bare hosts. */
export function safeHttpsUrl(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (!s || s.length > 2048 || /[\s<>"'`\\]/.test(s) || /[\u0000-\u001f\u007f]/.test(s)) return null;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port || !HOST.test(u.hostname)) return null;
  return u.href;
}

export interface ReferralConfig {
  enabled: boolean;
  /** id → own link, or "" for the plain sign-up link. */
  links: Record<string, string>;
}

export type LinkSource = 'agency' | 'env' | 'default' | 'signup';
export interface ResolvedLink {
  url: string | null;
  /** The link differs from the plain sign-up page (partner link). */
  is_referral: boolean;
  source: LinkSource | null;
}

export interface ResolveOptions {
  agency?: ReferralConfig | null;
  env?: Record<string, string> | null;
  defaults?: Readonly<Record<string, string>>;
  /** PGHL_REFERRALS_DISABLED=1 */
  disabled?: boolean;
}

/** Where a provider's "Create account" goes: agency override → env → defaults → plain sign-up URL. */
export function resolveLink(p: ReferralProvider, o: ResolveOptions = {}): ResolvedLink {
  const plain: ResolvedLink = { url: p.signup, is_referral: false, source: p.signup ? 'signup' : null };
  if (o.disabled || o.agency?.enabled === false) return plain;
  const layers: [LinkSource, Readonly<Record<string, string>> | null | undefined][] = [
    ['agency', o.agency?.links],
    ['env', o.env],
    ['default', o.defaults ?? REFERRAL_DEFAULTS],
  ];
  for (const [source, map] of layers) {
    if (!map || !Object.hasOwn(map, p.id)) continue;
    const v = map[p.id];
    // "" in an override = plain sign-up link on purpose; in the defaults it only means "none yet".
    if (v === '') {
      if (source === 'default') continue;
      return plain;
    }
    const url = safeHttpsUrl(v);
    if (!url) continue;
    return { url, is_referral: url !== p.signup, source };
  }
  return plain;
}

/** PGHL_REFERRALS as map; unknown ids and non-https values are dropped. `invalid` when it is set but no JSON object. */
export function parseEnvLinks(raw: string | undefined): { links: Record<string, string>; invalid: boolean } {
  if (!raw || !raw.trim()) return { links: {}, invalid: false };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { links: {}, invalid: true };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { links: {}, invalid: true };
  const links: Record<string, string> = {};
  for (const [k, v] of Object.entries(data)) {
    if (!BY_ID.has(k) || typeof v !== 'string') continue;
    if (v === '') links[k] = '';
    else {
      const url = safeHttpsUrl(v);
      if (url) links[k] = url;
    }
  }
  return { links, invalid: false };
}

export const referralsDisabledByEnv = () => /^(1|true|yes|on)$/i.test(String(process.env.PGHL_REFERRALS_DISABLED ?? '').trim());

/** Stored agency settings, cleaned (unknown ids and invalid URLs are ignored). */
export function cleanConfig(raw: unknown): ReferralConfig {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, any>) : {};
  const links: Record<string, string> = {};
  if (r.links && typeof r.links === 'object' && !Array.isArray(r.links)) {
    for (const [k, v] of Object.entries(r.links)) {
      if (!BY_ID.has(k) || typeof v !== 'string') continue;
      if (v === '') links[k] = '';
      else {
        const url = safeHttpsUrl(v);
        if (url) links[k] = url;
      }
    }
  }
  return { enabled: r.enabled !== false, links };
}

/** Validates PUT /api/agency/referrals; missing fields keep their value, `links[id] = null` removes an override. */
export function patchConfig(prev: ReferralConfig, body: unknown): ReferralConfig {
  const b = body && typeof body === 'object' ? (body as Record<string, any>) : {};
  let enabled = prev.enabled;
  if (b.enabled !== undefined) {
    if (typeof b.enabled !== 'boolean') throw bad("“enabled” must be true or false");
    enabled = b.enabled;
  }
  let links = prev.links;
  if (b.links !== undefined) {
    if (!b.links || typeof b.links !== 'object' || Array.isArray(b.links)) throw bad("“links” must be an object");
    links = {};
    for (const [k, v] of Object.entries(b.links as Record<string, unknown>)) {
      const p = BY_ID.get(k);
      if (!p) throw bad(`Unknown provider: ${k.slice(0, 40)}`);
      if (v === null || v === undefined) continue;
      if (v === '') {
        links[k] = '';
        continue;
      }
      const url = safeHttpsUrl(v);
      if (!url) throw bad(`${p.name}: only https links are allowed`);
      links[k] = url;
    }
  }
  return { enabled, links };
}

const SETTINGS_KEY = 'referrals';

export const referralsModule: Module = {
  name: 'referrals',
  migrations: [
    [
      '001-init',
      // Only a counter per provider and the day of the last click – no IP, user or browser data.
      `CREATE TABLE referral_clicks (
        provider TEXT PRIMARY KEY, clicks INTEGER NOT NULL DEFAULT 0, partner_clicks INTEGER NOT NULL DEFAULT 0, last_click_on TEXT
      );`,
    ],
  ],
  register(app) {
    const { db, router } = app;

    let cached: ReferralConfig | null = null;
    const config = (): ReferralConfig => {
      if (!cached) {
        const row = db.get('SELECT value FROM agency_settings WHERE key = ?', SETTINGS_KEY);
        let raw: unknown = null;
        try {
          raw = row ? JSON.parse(row.value) : null;
        } catch {
          raw = null;
        }
        cached = cleanConfig(raw);
      }
      return cached;
    };
    const save = (c: ReferralConfig) => {
      db.run('INSERT INTO agency_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', SETTINGS_KEY, JSON.stringify(c));
      cached = null;
    };
    const env = () => parseEnvLinks(process.env.PGHL_REFERRALS);
    // Test hook: app.services.referralDefaults replaces REFERRAL_DEFAULTS.
    const defaults = (): Readonly<Record<string, string>> => app.services.referralDefaults ?? REFERRAL_DEFAULTS;
    const resolve = (p: ReferralProvider) => resolveLink(p, { agency: config(), env: env().links, defaults: defaults(), disabled: referralsDisabledByEnv() });

    /** For other modules (e.g. BYOK presets server-side): the /go/ link of a provider, or null. */
    app.services.signupLink = (id: string) => {
      const p = referralProvider(id);
      if (!p) return null;
      const r = resolve(p);
      return r.url ? { id: p.id, name: p.name, url: `${app.baseUrl()}/go/${p.id}`, is_referral: r.is_referral } : null;
    };

    // --- redirect + click counter ---------------------------------------------------------------
    // Only catalogue ids, only to their resolved URL; query strings are ignored (no open redirect).
    router.get('/go/:provider', 'public', (ctx): RawResult => {
      const p = referralProvider(ctx.params.provider);
      const r = p ? resolve(p) : null;
      if (!p || !r?.url) return { __raw: true, status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }, body: "Unknown provider" };
      db.run(
        `INSERT INTO referral_clicks (provider, clicks, partner_clicks, last_click_on) VALUES (?, 1, ?, ?)
         ON CONFLICT(provider) DO UPDATE SET clicks = clicks + 1, partner_clicks = partner_clicks + excluded.partner_clicks, last_click_on = excluded.last_click_on`,
        p.id,
        r.is_referral ? 1 : 0,
        now().slice(0, 10),
      );
      return { __raw: true, status: 302, headers: { location: r.url, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow' }, body: '' };
    });

    // --- for every logged-in user: what the "Create account" links show ------------------------
    router.get('/api/referrals', 'user', () => {
      // `sponsor` says whose partner link it is: the maintainer's default or one the operator set.
      const out: Record<string, { name: string; url: string; is_referral: boolean; sponsor?: 'gohigh' | 'operator' }> = {};
      for (const p of REFERRAL_PROVIDERS) {
        const r = resolve(p);
        if (r.url) out[p.id] = { name: p.name, url: `/go/${p.id}`, is_referral: r.is_referral, ...(r.is_referral ? { sponsor: r.source === 'default' ? 'gohigh' : 'operator' } : {}) };
      }
      return out;
    });

    // --- agency: catalogue, defaults, overrides, clicks ------------------------------------------
    const overview = () => {
      const c = config();
      const e = env();
      const clicks = new Map(db.all('SELECT * FROM referral_clicks').map((r) => [r.provider as string, r]));
      const providers = REFERRAL_PROVIDERS.map((p) => {
        const r = resolve(p);
        const k = clicks.get(p.id);
        return {
          id: p.id,
          name: p.name,
          category: p.category,
          signup: p.signup,
          default_url: Object.hasOwn(defaults(), p.id) ? safeHttpsUrl(defaults()[p.id]) : null,
          env_url: Object.hasOwn(e.links, p.id) ? e.links[p.id] : null,
          override: Object.hasOwn(c.links, p.id) ? c.links[p.id] : null,
          url: r.url,
          is_referral: r.is_referral,
          source: r.source,
          go: r.url ? `/go/${p.id}` : null,
          clicks: Number(k?.clicks ?? 0),
          partner_clicks: Number(k?.partner_clicks ?? 0),
          last_click_on: k?.last_click_on ?? null,
        };
      });
      return {
        enabled: c.enabled,
        disabled_by_env: referralsDisabledByEnv(),
        env_set: Object.keys(e.links).length > 0,
        env_invalid: e.invalid,
        categories: REFERRAL_CATEGORIES.filter((cat) => providers.some((p) => p.category === cat)),
        total_clicks: providers.reduce((n, p) => n + p.clicks, 0),
        providers,
      };
    };
    router.get('/api/agency/referrals', 'admin', overview);
    router.put('/api/agency/referrals', 'admin', (ctx) => {
      save(patchConfig(config(), ctx.body));
      return overview();
    });
    router.delete('/api/agency/referrals/clicks', 'admin', () => {
      db.run('DELETE FROM referral_clicks');
      return overview();
    });

    // --- MCP: the agent recommends the right sign-up link ------------------------------------------
    const TOOLS: Tool[] = [
      {
        name: 'ghl_provider_signup_link',
        title: 'Provider sign-up link',
        description: `Get a sign-up link for a provider needed by an integration, such as an AI API key, email or SMS delivery, or payments. Returns the /go/<id> redirect. is_referral=true means this is a partner link (sponsor gohigh = HyperLevel maintainer; operator = this installation's operator). Clearly label it as a partner link when recommending it. Provider IDs: ${REFERRAL_PROVIDERS.map((p) => p.id).join(', ')}.`,
        inputSchema: { type: 'object', properties: { provider: { type: 'string', description: 'Provider ID or name, for example kie, fal, openai, twilio, resend, stripe' } }, required: ['provider'], additionalProperties: false },
        annotations: { readOnlyHint: true, openWorldHint: false },
        run: async (_call, a) => {
          const q = String(a.provider ?? '').trim().toLowerCase();
          const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
          const p = referralProvider(q) ?? REFERRAL_PROVIDERS.find((x) => norm(x.name) === norm(q) || (norm(q).length >= 3 && norm(x.name).startsWith(norm(q))));
          if (!p) throw bad(`Unknown provider “${q.slice(0, 40)}”; known: ${REFERRAL_PROVIDERS.map((x) => x.id).join(', ')}`);
          const r = resolve(p);
          if (!r.url) throw bad(`No sign-up link is stored for ${p.name}`);
          return {
            provider: p.id,
            name: p.name,
            category: p.category,
            url: `${app.baseUrl()}/go/${p.id}`,
            is_referral: r.is_referral,
            ...(r.is_referral ? { sponsor: r.source === 'default' ? 'gohigh' : 'operator' } : {}),
            label: r.is_referral ? "Partner link" : 'Sign-up link',
            note: !r.is_referral
            ? 'The provider’s standard sign-up link.'
              : r.source === 'default'
                ? 'Partner link: The user’s sign-up supports HyperLevel development at no extra cost. Clearly label it as a partner link.'
                : 'Partner link from this installation’s operator. The user pays no extra cost. Clearly label it as a partner link.',
          };
        },
      },
    ];
    app.services.mcpTools = [...(app.services.mcpTools ?? []), ...TOOLS];
  },
};
