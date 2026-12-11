import { isSimple } from '../../../server/services/areas-model';

/**
 * Einstellungen and Agentur in the Einfach-Modus (pure – shared by web/src/areas/SettingsTabs.tsx and
 * tests/easy-settings.test.ts).
 *
 * The tab bar shows the sections a busy admin actually opens: the essential ones plus those of the chosen goals. Every
 * other section sits under "Weitere Einstellungen" (Agentur: "Weitere Bereiche") – grouped and searchable, one click
 * away. The section that is open always shows in the bar (links and tours into a folded section keep working). Profi
 * (or no goals) shows every tab as before. docs/theming.md#einfach-modus explains the behaviour.
 */

export interface TabGroup {
  id: string;
  tabs: readonly string[];
}

/** In the tab bar in Einfach-Modus whenever the login has them (Team/Sub-Accounts only for admins, Abo only with a plan). */
export const SETTINGS_ESSENTIAL = ['company', 'messaging', 'ai-providers', 'team', 'subscription', 'appearance', 'account'] as const;

/** Sections a goal adds to the tab bar (goal ids of server/services/areas-model.ts). */
export const SETTINGS_BY_GOAL: Readonly<Record<string, readonly string[]>> = {
  leads: ['channels', 'chat'],
  courses: ['billing', 'stripe'],
  agency: ['locations', 'channels'],
  office: ['billing', 'stripe'],
};

/** The groups of "Weitere Einstellungen" in display order (labels live in SettingsTabs.tsx, so they are translated). */
export const SETTINGS_GROUPS: readonly TabGroup[] = [
  { id: 'messages', tabs: ['messaging', 'deliverability', 'channels', 'more-channels', 'telephony', 'chat', 'inbox'] },
  { id: 'money', tabs: ['billing', 'stripe', 'reviews'] },
  { id: 'ai', tabs: ['ai-providers', 'ai', 'ai-tools', 'voice', 'memory'] },
  { id: 'service', tabs: ['helpdesk'] },
  { id: 'data', tabs: ['fields', 'custom-values', 'consent', 'api', 'import', 'umzug'] },
  { id: 'account', tabs: ['company', 'team', 'locations', 'subscription', 'appearance', 'account'] },
];

/** What people type when they look for a setting, beyond the section's (translated) label. */
export const SETTINGS_KEYWORDS: Readonly<Record<string, string>> = {
  company: 'Company logo address time zone legal notice website phone',
  messaging: 'SMTP sender inbox Gmail Outlook tracking opens clicks SMS Twilio gateway inbound test',
  deliverability: 'SPF DKIM DMARC DNS Domain Zustellbarkeit Spam deliverability',
  channels: 'WhatsApp Facebook Instagram Messenger Meta',
  'more-channels': 'Telegram Discord Slack LinkedIn TikTok Google Business',
  telephony: 'Phone calls number voicemail browser phone voice',
  billing: 'Invoice tax ID VAT ID IBAN bank invoice numbering e-invoice small business payment terms tax',
  stripe: 'Stripe payment PayPal Mollie checkout',
  reviews: 'Review Google rating stars',
  chat: 'Live chat widget website embed',
  ai: 'AI assistant responses bot',
  'ai-tools': 'AI tools MCP tools',
  helpdesk: 'Service tickets SLA knowledge base customer portal helpdesk',
  inbox: 'Team inbox assignment round robin SLA inbox',
  fields: 'Custom fields tags properties',
  'custom-values': 'Placeholders variables custom values',
  consent: 'Privacy consent double opt-in legal GDPR',
  api: 'API keys webhooks Zapier Make n8n signature REST',
  'ai-providers': 'AI providers OpenAI Anthropic Claude Gemini Ollama OpenRouter keys BYOK model',
  voice: 'Voice text to speech TTS ElevenLabs',
  memory: 'Memory Cognee knowledge',
  import: 'Import HubSpot GoHighLevel CSV',
  umzug: 'Migration move GoHighLevel',
  team: 'Users staff roles permissions 2FA',
  locations: 'Sub-accounts clients backups',
  subscription: 'Subscription plan cloud',
  appearance: 'Appearance theme color dark simple mode pro goals menu',
  account: 'Password 2FA devices language calendar push',
};

// --- Agentur ---------------------------------------------------------------------------------------------------------

/** The Agentur tabs an agency works with every week; the cross-project lists, API, logs and system sit under "Weitere Bereiche". */
export const AGENCY_ESSENTIAL = ['projects', 'clients', 'saas', 'cloud', 'snapshots', 'domains', 'branding'] as const;

export const AGENCY_GROUPS: readonly TabGroup[] = [
  { id: 'overview', tabs: ['projects', 'contacts', 'deals', 'tasks', 'docs'] },
  { id: 'clients', tabs: ['clients', 'saas', 'cloud', 'snapshots', 'umzug'] },
  { id: 'brand', tabs: ['domains', 'branding', 'login'] },
  { id: 'connect', tabs: ['integrations', 'partner-links', 'api', 'mcp-servers', 'ai-tools', 'ai-providers'] },
  { id: 'system', tabs: ['feedback', 'audit', 'system'] },
];

export const AGENCY_KEYWORDS: Readonly<Record<string, string>> = {
  projects: 'Projects sub-accounts overview',
  contacts: 'All contacts',
  deals: 'All deals opportunities',
  tasks: 'All tasks',
  docs: 'Documents artifacts docs',
  clients: 'Clients create sub-account branding',
  saas: 'SaaS plans subscription pricing rebilling',
  cloud: 'Cloud console',
  snapshots: 'Snapshots templates starter kit',
  umzug: 'Migration GoHighLevel',
  domains: 'Domains DNS SSL HTTPS',
  branding: 'White label logo color login page favicon branding',
  login: 'Sign-in SSO OIDC Google Microsoft passkey 2FA',
  integrations: 'Integrations Postiz Google Microsoft OAuth Supabase Todoist Nango Composio',
  'partner-links': 'Partner links affiliate',
  api: 'API MCP keys',
  'mcp-servers': 'MCP servers tools',
  'ai-tools': 'AI tools',
  'ai-providers': 'AI providers OpenAI Anthropic Claude Gemini Ollama BYOK keys',
  feedback: 'Bugs requests feedback',
  audit: 'Audit log',
  system: 'System health backups updates',
};

// --- shared rules ------------------------------------------------------------------------------------------------------

/** The sections in the settings tab bar for these goals (essential + the goals' extras); null outside Einfach-Modus (= all). */
export function essentialSettings(goals: readonly string[]): string[] | null {
  if (!isSimple(goals)) return null;
  const out: string[] = [...SETTINGS_ESSENTIAL];
  for (const g of goals) for (const k of SETTINGS_BY_GOAL[g] ?? []) if (!out.includes(k)) out.push(k);
  return out;
}

/**
 * Splits tabs (keys in display order) into the tab bar and the folded rest. `essential` null = Profi: all in the bar.
 * The open tab always stays in the bar; the bar never ends up empty.
 */
export function splitTabs(keys: readonly string[], essential: readonly string[] | null, current?: string): { main: string[]; more: string[] } {
  if (!essential) return { main: [...keys], more: [] };
  const keep = new Set([...essential, ...(current ? [current] : [])]);
  const main = keys.filter((k) => keep.has(k));
  if (!main.length) return { main: [...keys], more: [] };
  return { main, more: keys.filter((k) => !keep.has(k)) };
}

/** Einstellungen: tab bar and "Weitere Einstellungen". */
export const splitSettingsTabs = (keys: readonly string[], opts: { goals: readonly string[]; current?: string }) => splitTabs(keys, essentialSettings(opts.goals), opts.current);

/** Agentur: tab bar and "Weitere Bereiche". */
export const splitAgencyTabs = (keys: readonly string[], opts: { goals: readonly string[]; current?: string }) => splitTabs(keys, isSimple(opts.goals) ? AGENCY_ESSENTIAL : null, opts.current);

/** The given tabs in their groups (group order, then tab order); tabs in no group come last under "other". */
export function groupTabs(keys: readonly string[], groups: readonly TabGroup[]): { id: string; tabs: string[] }[] {
  const seen = new Set<string>();
  const out: { id: string; tabs: string[] }[] = [];
  for (const g of groups) {
    const tabs = g.tabs.filter((k) => keys.includes(k) && !seen.has(k));
    tabs.forEach((k) => seen.add(k));
    if (tabs.length) out.push({ id: g.id, tabs });
  }
  const rest = keys.filter((k) => !seen.has(k));
  if (rest.length) out.push({ id: 'other', tabs: rest });
  return out;
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss');

export const groupSettings = (keys: readonly string[]) => groupTabs(keys, SETTINGS_GROUPS);

/** The tabs matching a search (every word must appear in the label, the key or the search words); empty query = all. */
export function searchTabs(query: string, tabs: readonly (readonly [string, string])[], keywords: Readonly<Record<string, string>>): string[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return tabs.map(([k]) => k);
  return tabs.filter(([k, label]) => {
    const hay = fold(`${label} ${k} ${keywords[k] ?? ''}`);
    return words.every((w) => hay.includes(w));
  }).map(([k]) => k);
}

export const searchSettings = (query: string, tabs: readonly (readonly [string, string])[]) => searchTabs(query, tabs, SETTINGS_KEYWORDS);
