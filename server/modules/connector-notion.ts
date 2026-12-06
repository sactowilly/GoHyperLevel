import type { App, Module } from '../core/app.js';
import { render } from '../core/template.js';
import { NOTION_TOKEN, NOTION_VERSION, connectorFetch, notionBlocks, notionPageId, readJson, registerConnector, type ConnectorConfig } from '../services/connectors.js';

/**
 * Native connector Notion: an internal integration token (secret_…/ntn_…) and a default page.
 * Workflow action "Notion-Seite ergänzen" (`notion_append`) appends a heading and paragraphs
 * (merge fields allowed) to that page or another one shared with the integration.
 */

const API = 'https://api.notion.com/v1';

const notion = (app: App, token: string, method: string, path: string, body?: unknown) =>
  connectorFetch(app)(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'notion-version': NOTION_VERSION, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    timeoutMs: 15_000,
    maxBytes: 512 * 1024,
  }).then((r) => readJson(r, 'Notion'));

async function test(app: App, cfg: ConnectorConfig): Promise<string> {
  const me = await notion(app, cfg.token, 'GET', '/users/me');
  let page = '';
  if (cfg.page_id) {
    const id = notionPageId(cfg.page_id);
    if (!id) throw new Error("Invalid page ID");
    await notion(app, cfg.token, 'GET', `/pages/${id}`);
    page = ' · page is reachable';
  }
  return `Connected as ${String(me?.name ?? me?.bot?.owner?.workspace_name ?? 'Integration').slice(0, 60)}${page}`;
}

export const connectorNotionModule: Module = {
  name: 'connector-notion',
  register(app) {
    registerConnector(app, {
      key: 'notion',
      name: 'Notion (Token)',
      category: 'Productivity',
      icon: 'doc',
      description: 'Append notes, lead details, or AI-generated text from workflows to a Notion page using your integration token.',
      credentials: 'Internal integration token (secret_…/ntn_…) and default page under Apps → Direct connections. Share the page with your integration.',
      fields: [
        { key: 'token', label: 'Integration token', secret: true, required: true, pattern: NOTION_TOKEN, patternHint: 'Notion tokens start with secret_ or ntn_', placeholder: 'ntn_…', help: 'notion.so/my-integrations → New internal integration → “Internal Integration Secret.”' },
        { key: 'page_id', label: 'Default page (link or ID)', required: true, max: 300, placeholder: 'https://www.notion.so/…', help: 'On the page, choose ••• → Connections → Add your integration.' },
      ],
      test,
      steps: ["Append to Notion page"],
      guide: ['At notion.so/my-integrations, create a new internal integration and copy its secret.', 'Open the target page in Notion → ••• → Connections → Add connection.', 'Enter the token and page link under Apps → Direct connections → Notion, then test the connection.'],
      actions: {
        notion_append: async (a, cfg, _run, step, vars) => {
          const page = notionPageId(step.page_id ? render(String(step.page_id), vars) : cfg.page_id);
          if (!page) throw new Error("Notion page missing or invalid");
          const blocks = notionBlocks(render(String(step.text ?? ''), vars), step.heading ? render(String(step.heading), vars) : undefined);
          if (!blocks.length) throw new Error("No text for Notion");
          await notion(a, cfg.token, 'PATCH', `/blocks/${page}/children`, { children: blocks });
          return `Notion: appended ${blocks.length} ${blocks.length === 1 ? 'block' : 'blocks'}`;
        },
      },
    });
  },
};
