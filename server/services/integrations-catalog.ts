/**
 * The integrations catalogue (Agency → Integrations → Catalog, Sub-account → Apps): every
 * built-in integration with category, where it is set up and a short guide. Live status comes
 * from the module's probes, which read the existing status endpoints.
 */

export type CatalogStatus = 'ok' | 'partial' | 'missing' | 'info' | 'unavailable';

export interface CatalogEntry {
  key: string;
  name: string;
  category: string;
  /** Icon name of the web app's icon map. */
  icon: string;
  description: string;
  /** location = per sub-account, agency = once for the agency, both = agency app + per sub-account connection */
  scope: 'location' | 'agency' | 'both';
  /** Where it is set up inside the app (route below /app/). */
  setup?: { location?: string; agency?: string };
  /** What the user enters, and where. */
  credentials: string;
  guide?: string[];
  docs?: string;
}

export const CATEGORIES = ['Payments', 'Communication', 'Calendar & Google', 'AI', 'Marketing', 'Productivity', 'Data', 'Automation', 'Migration'] as const;

export const CATALOG: CatalogEntry[] = [
  { key: 'stripe', name: 'Stripe', category: 'Payments', icon: 'card', scope: 'location', setup: { location: 'settings/stripe' }, description: 'Accept online invoice payments, payment links, subscriptions, order bumps, and upsells.', credentials: 'Enter the Secret Key (sk_…/rk_…) and Webhook Secret (whsec_…) for each sub-account under Settings → Stripe.', docs: 'docs/stripe.md' },
  { key: 'twilio', name: 'Twilio', category: 'Communication', icon: 'phone', scope: 'location', setup: { location: 'settings/telephony' }, description: 'SMS, telephony, browser calling, and AI voice agents.', credentials: 'Enter the Account SID, Auth Token, and phone number under Settings → Telephony (SMS is under Email & SMS).', docs: 'docs/self-hosting.md#telephony-twilio' },
  { key: 'meta', name: 'Meta: WhatsApp, Messenger, Instagram', category: 'Communication', icon: 'whatsapp', scope: 'location', setup: { location: 'settings/channels' }, description: 'Manage WhatsApp Business, Facebook Messenger, and Instagram Direct in the inbox.', credentials: 'Enter the App Secret, WhatsApp token and Phone Number ID, or page token, under Settings → Channels.', docs: 'docs/meta-channels.md' },
  { key: 'email', name: 'Email (SMTP) & Mailboxes (IMAP)', category: 'Communication', icon: 'email', scope: 'both', setup: { location: 'settings/messaging', agency: 'agency/integrations' }, description: 'Send through your SMTP server and sync inboxes, sent mail, and drafts through IMAP.', credentials: 'Enter SMTP server, username, and password under Settings → Email & SMS; configure IMAP mailboxes under Agency → Integrations → Setup.' },
  { key: 'google_microsoft', name: 'Google & Microsoft (OAuth)', category: 'Calendar & Google', icon: 'calendars', scope: 'both', setup: { agency: 'agency/integrations', location: 'settings/account' }, description: 'Two-way sync with Google Calendar and Outlook for each login; also required for the Google Business Profile.', credentials: 'Add your OAuth app Client ID and Client Secret under Agency → Integrations → Setup, then connect each login under Settings → My Account.', docs: 'docs/self-hosting.md#connect-google--microsoft-oauth' },
  { key: 'google_business', name: 'Google Business Profile', category: 'Calendar & Google', icon: 'place', scope: 'location', setup: { location: 'settings/reviews' }, description: 'View and reply to reviews and publish Google posts.', credentials: 'Connect Google and choose a location under Settings → Reviews (requires the agency OAuth app).', docs: 'docs/self-hosting.md#google-reviews' },
  { key: 'anthropic', name: 'Anthropic (Claude)', category: 'AI', icon: 'claude', scope: 'location', setup: { location: 'settings/ai' }, description: 'AI assistant in the inbox, chatbot, AI text in workflows, and AI voice agent.', credentials: 'Enter the Anthropic API key (sk-ant-…) under Settings → AI Assistant, or configure one for the whole server.', docs: 'docs/ai-assistant.md' },
  { key: 'mcp', name: 'MCP Server (Claude & more)', category: 'AI', icon: 'bot', scope: 'both', setup: { agency: 'agency/api', location: 'settings/api' }, description: 'Use Claude, Cursor, and other MCP clients to manage projects, contacts, deals, and inbox through /mcp.', credentials: 'Use an agency key (pghla_…) from Agency → API & MCP or a sub-account key (pghl_…).', docs: 'docs/api.md#mcp-server', guide: ['Go to Agency → API & MCP → “Create key” (read or write access).', 'In Claude Code: claude mcp add --transport http ghl https://<your-domain>/mcp --header "Authorization: Bearer pghla_…"', 'In Claude Desktop/claude.ai, add a connector with the URL https://<your-domain>/mcp and the key as a Bearer token.'] },
  { key: 'norman', name: 'Norman (accounting via MCP)', category: 'Productivity', icon: 'invoices', scope: 'agency', setup: { agency: 'agency/api' }, description: 'Norman reads invoices through the MCP server and links them with accounting records.', credentials: 'Use an agency key from Agency → API & MCP; add https://<your-domain>/mcp in Norman.', guide: ['Go to Agency → API & MCP and create a “Norman” key with write access so links can be saved.', 'In Norman, add the MCP server URL https://<your-domain>/mcp and the key as a Bearer token.', 'Norman uses ghl_list_invoices and ghl_link_invoice; linked invoices display the “Norman” label.'] },
  { key: 'todoist', name: 'Todoist', category: 'Productivity', icon: 'todo', scope: 'agency', setup: { agency: 'agency/integrations' }, description: 'Sync tasks across all sub-accounts in both directions.', credentials: 'Add a personal API token (Todoist → Settings → Integrations → Developer) under Agency → Integrations → Setup.', docs: 'docs/todoist.md' },
  { key: 'postiz', name: 'Postiz (Social Planner)', category: 'Marketing', icon: 'social', scope: 'agency', setup: { agency: 'agency/integrations' }, description: 'Publish Social Planner posts to X, LinkedIn, Instagram, and other networks.', credentials: 'Enter your Postiz instance URL and Public API key under Agency → Integrations → Setup.', docs: 'docs/self-hosting.md#social-planner-postiz' },
  { key: 'ads', name: 'Ad accounts (Meta & Google Ads)', category: 'Marketing', icon: 'attribution', scope: 'location', setup: { location: 'attribution/settings' }, description: 'View campaign spend, clicks, and leads, plus CPL and ROAS attribution.', credentials: 'Meta: ad account ID and token. Google: customer ID, developer token, OAuth client, and refresh token under Attribution → Tracking & Ad Accounts.', docs: 'docs/growth.md#ad-reports-meta-ads--google-ads' },
  { key: 'supabase', name: 'Supabase mirror', category: 'Data', icon: 'layers', scope: 'agency', setup: { agency: 'agency/integrations' }, description: 'Continuously mirror projects, contacts, deals, tasks, and invoices to your Supabase instance.', credentials: 'Enter the project URL and Service Role key under Agency → Integrations → Setup.', docs: 'docs/self-hosting.md#supabase-mirror' },
  {
    key: 'zapier',
    name: 'Zapier',
    category: 'Automation',
    icon: 'trigger',
    scope: 'location',
    setup: { location: 'settings/api' },
    description: 'Ready-to-use Zapier app in the repository (integrations/zapier): instant REST-hook triggers, actions, and searches.',
    credentials: 'Enter an API key (pghl_…) under Settings → API & Webhooks, then provide the URL and key when connecting Zapier.',
    docs: 'docs/integrations.md#zapier',
    guide: ['One-time setup (agency): in integrations/zapier, run “npm install”, then “zapier login” and “zapier push”. The app stays private in your Zapier account.', 'Invite members with “zapier users:add <email>” or use an invitation link from the Zapier Developer Portal.', 'In your Zap, choose the “HyperLevel” app and enter your URL (https://<your-domain>) and API key.', 'Triggers such as “New Contact” or “Deal Won” subscribe automatically through a REST hook and appear below in the delivery log.'],
  },
  {
    key: 'make',
    name: 'Make',
    category: 'Automation',
    icon: 'workflows',
    scope: 'location',
    setup: { location: 'settings/api' },
    description: 'Custom Make app as JSON in the repository (integrations/make): connection, instant triggers, actions, and searches.',
    credentials: 'Enter an API key (pghl_…) under Settings → API & Webhooks, then add it when creating the Make connection.',
    docs: 'docs/integrations.md#make',
    guide: ['In Make, go to Custom Apps → “Create a new app” and name it “HyperLevel”.', 'Copy Base, Connection, Webhooks, Modules, and RPCs from integrations/make/ into their matching tabs (see the README in that folder).', 'In your scenario, choose “New Event (instant)”. Make registers the webhook automatically.'],
  },
  {
    key: 'n8n',
    name: 'n8n',
    category: 'Automation',
    icon: 'braces',
    scope: 'location',
    setup: { location: 'settings/api' },
    description: 'Importable workflow templates (integrations/n8n) with HTTP request and webhook nodes.',
    credentials: 'In n8n, create a “Header Auth” credential with the name Authorization and value “Bearer pghl_…”.',
    docs: 'docs/integrations.md#n8n',
    guide: ['In n8n, go to Workflows → “Import from File” and choose a template from integrations/n8n.', 'Create a Header Auth credential (Authorization: Bearer pghl_…) and select it in the HTTP request nodes.', 'Set the BASE_URL variable in the nodes to your domain, then run the subscription workflow once.'],
  },
  {
    key: 'rest_hooks',
    name: 'REST-Hooks & API',
    category: 'Automation',
    icon: 'webhook',
    scope: 'location',
    setup: { location: 'settings/api' },
    description: 'Subscribe to signed events with retries and delivery logs, call actions through REST, and browse the OpenAPI description.',
    credentials: 'Create an API key (pghl_…) under Settings → API & Webhooks.',
    docs: 'docs/integrations.md#rest-hooks',
    guide: ['Subscribe with POST /api/hooks and {"target_url": "https://…", "event": "contact.created"}; unsubscribe with DELETE /api/hooks/<id>.', 'Verify the signature: x-pghl-signature = sha256(secret + body). The secret is returned in the response.', 'Browse all endpoints at /api/docs.html or /api/openapi.json.'],
  },
  {
    key: 'inbound_webhooks',
    name: 'Inbound Webhooks',
    category: 'Automation',
    icon: 'send',
    scope: 'location',
    setup: { location: 'workflows' },
    description: 'Use the “Webhook received” trigger to accept any JSON, map its fields, and start a workflow.',
    credentials: 'None. The secret URL is shown in the workflow; an HMAC signature is optional.',
    docs: 'docs/integrations.md#inbound-webhooks',
    guide: ['Create a workflow, choose the “Webhook received” trigger, and save it.', 'Enter the URL in the sending tool and send a test request.', 'Map fields from the test data to contact fields and activate the workflow.'],
  },
  {
    key: 'hubspot',
    name: 'HubSpot Import',
    category: 'Migration',
    icon: 'download',
    scope: 'location',
    setup: { location: 'settings/import' },
    description: 'Import owners, contacts, companies, deals and pipelines, notes, tasks, activities, tickets, and lists.',
    credentials: 'Enter a HubSpot Private App token (pat-…) under Settings → Import. It is stored encrypted.',
    docs: 'docs/integrations.md#hubspot-import',
    guide: ['In HubSpot, go to Settings → Integrations → Private Apps → “Create a private app”.', 'Use these scopes: crm.objects.contacts/companies/deals/owners.read, crm.schemas.contacts.read, crm.lists.read, tickets, sales-email-read.', 'Enter the token under Settings → Import, run a preview, then import. Imports can be repeated.'],
  },
  { key: 'ghl', name: 'GoHighLevel Import', category: 'Migration', icon: 'download', scope: 'location', setup: { location: 'settings/import' }, description: 'Import contacts, fields, tags, pipelines, opportunities, calendars, and appointments from GHL.', credentials: 'Enter the GHL sub-account Private Integration Token (pit-…) under Settings → Import. The token is not stored.' },
];

export interface ProbeResult {
  status: CatalogStatus;
  detail: string;
}

/** Agency view of a per-sub-account integration: "3 of 5 sub-accounts". */
export function aggregate(results: ProbeResult[]): ProbeResult {
  const real = results.filter((r) => r.status !== 'unavailable');
  if (!real.length) return results[0] ?? { status: 'unavailable', detail: 'Module not installed' };
  const ok = real.filter((r) => r.status === 'ok').length;
  const partial = real.filter((r) => r.status === 'partial').length;
  const info = real.every((r) => r.status === 'info');
  if (info) return real[0];
  const detail = `${ok} of ${real.length} sub-account${real.length === 1 ? '' : 's'} configured${partial ? `, ${partial} partially configured` : ''}`;
  return { status: ok ? 'ok' : partial ? 'partial' : 'missing', detail };
}
