/**
 * Known remote MCP servers to start from (Settings/Agency → MCP servers → Presets). URLs and auth
 * as documented by the vendors (October 2026) – vendors move endpoints, so every preset links its docs.
 * `signup` is the provider catalog id in modules/referrals.ts ("Create account").
 */

export interface McpPreset {
  id: string;
  name: string;
  /** Server URL; `<…>` parts must be replaced by the admin. */
  url: string;
  transport: 'auto' | 'http' | 'sse';
  auth: 'none' | 'bearer' | 'oauth';
  /** Bearer alternative to OAuth (or OAuth alternative to a token). */
  alt_auth?: 'bearer' | 'oauth';
  header_name?: string;
  /** What the token is (shown under the field). */
  token_hint?: string;
  /** OAuth: the server supports dynamic client registration (no client id needed). */
  dcr?: boolean;
  docs: string;
  signup?: string;
  note: string;
  license?: string;
  self_hosted?: boolean;
}

export const MCP_PRESETS: McpPreset[] = [
  {
    id: 'anythingmcp',
    name: 'AnythingMCP (self-hosted)',
    url: 'https://<your-anythingmcp-instance>/mcp',
    transport: 'auto',
    auth: 'bearer',
    alt_auth: 'oauth',
    token_hint: 'API key from the AnythingMCP dashboard',
    docs: 'https://github.com/HelpCode-ai/anythingmcp',
    note: 'Self-hosted MCP gateway that turns REST, SOAP, GraphQL, and SQL systems (ERP, online store, and more) into MCP tools. If it runs on a private network, allow internal network access.',
    license: 'AGPL-3.0',
    self_hosted: true,
  },
  {
    id: 'github',
    name: 'GitHub (official MCP server)',
    url: 'https://api.githubcopilot.com/mcp/',
    transport: 'http',
    auth: 'bearer',
    alt_auth: 'oauth',
    token_hint: 'Fine-grained Personal Access Token (github.com → Settings → Developer settings)',
    docs: 'https://github.com/github/github-mcp-server',
    signup: 'github',
    note: 'Issues, pull requests, code, and Actions. A personal access token is simplest; OAuth requires your own GitHub OAuth app because dynamic registration is unavailable.',
  },
  {
    id: 'notion',
    name: 'Notion MCP',
    url: 'https://mcp.notion.com/mcp',
    transport: 'auto',
    auth: 'oauth',
    dcr: true,
    docs: 'https://developers.notion.com/docs/mcp',
    signup: 'notion',
    note: 'Search, read, and create pages and databases. OAuth only; select Connect to authorize your workspace.',
  },
  {
    id: 'linear',
    name: 'Linear',
    url: 'https://mcp.linear.app/mcp',
    transport: 'auto',
    auth: 'oauth',
    alt_auth: 'bearer',
    dcr: true,
    token_hint: 'Alternatively, use a Linear API key',
    docs: 'https://linear.app/docs/mcp',
    signup: 'linear',
    note: 'Issues, projects, and comments in Linear.',
  },
  {
    id: 'atlassian',
    name: 'Atlassian (Jira & Confluence)',
    url: 'https://mcp.atlassian.com/v1/mcp',
    transport: 'auto',
    auth: 'oauth',
    dcr: true,
    docs: 'https://support.atlassian.com/atlassian-rovo-mcp-server/docs/getting-started-with-the-atlassian-remote-mcp-server/',
    signup: 'atlassian',
    note: 'Jira issues and Confluence pages through the Atlassian Rovo MCP server. OAuth with dynamic registration.',
  },
  {
    id: 'zapier',
    name: 'Zapier MCP',
    url: 'https://mcp.zapier.com/api/v1/connect',
    transport: 'auto',
    auth: 'bearer',
    token_hint: 'MCP server connection token (mcp.zapier.com)',
    docs: 'https://docs.zapier.com/mcp/get-started/connect/other',
    signup: 'zapier',
    note: 'Thousands of Zapier actions that you enable at mcp.zapier.com.',
  },
  {
    id: 'make',
    name: 'Make MCP',
    url: 'https://<zone>.make.com/mcp',
    transport: 'http',
    auth: 'bearer',
    alt_auth: 'oauth',
    token_hint: 'MCP token (Make → Profile → API/MCP); for example, <zone> could be eu2',
    docs: 'https://developers.make.com/mcp-server',
    signup: 'make',
    note: 'Use Make scenarios as tools. Connect with a token through your zone host or with OAuth at https://mcp.make.com.',
  },
  {
    id: 'stripe',
    name: 'Stripe MCP',
    url: 'https://mcp.stripe.com',
    transport: 'http',
    auth: 'bearer',
    alt_auth: 'oauth',
    token_hint: 'Restricted key (rk_…) with only the permissions you need',
    docs: 'https://docs.stripe.com/mcp',
    signup: 'stripe',
    note: 'Customers, payments, invoices, and documentation search in Stripe. A restricted key is recommended.',
  },
  {
    id: 'supabase',
    name: 'Supabase MCP',
    url: 'https://mcp.supabase.com/mcp?read_only=true',
    transport: 'http',
    auth: 'oauth',
    alt_auth: 'bearer',
    dcr: true,
    token_hint: 'Alternatively, use a personal access token (supabase.com → Account → Access Tokens)',
    docs: 'https://supabase.com/docs/guides/getting-started/mcp',
    signup: 'supabase',
    note: 'Tables, SQL, and projects. This preset is read-only (read_only=true); project_ref=… limits access to one project.',
  },
  {
    id: 'sentry',
    name: 'Sentry',
    url: 'https://mcp.sentry.dev/mcp',
    transport: 'auto',
    auth: 'oauth',
    dcr: true,
    docs: 'https://docs.sentry.io/product/sentry-mcp/',
    signup: 'sentry',
    note: 'Errors, issues, and releases from Sentry.',
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare (Docs)',
    url: 'https://docs.mcp.cloudflare.com/mcp',
    transport: 'auto',
    auth: 'none',
    docs: 'https://developers.cloudflare.com/agents/model-context-protocol/mcp-servers-for-cloudflare/',
    signup: 'cloudflare',
    note: 'Cloudflare documentation with no sign-in required. Other Cloudflare servers (such as bindings.mcp.cloudflare.com/mcp and observability.mcp.cloudflare.com/mcp) use OAuth.',
  },
];
