import type { App, Module } from '../core/app.js';
import { ymdInTz } from '../core/time.js';
import { sha256 } from '../core/util.js';
import { teamOf } from './wfx-crm.js';
import { appCall, appMeta, MAP_FIELD, NANGO_FIELD, qs, saveResult, setVars, usesNango, whenOf, WHEN_FIELDS, type AppSpec } from '../services/app-kit.js';
import { connectorFetch, NOTION_VERSION, notionPageId, readJson, registerConnector, spreadsheetId, type ConnectorConfig } from '../services/connectors.js';
import { addToDate, parseDate, parseNumber } from '../services/formatters.js';
import { registerActionMeta, requireText, rowsOf, text, tzOf, type ActionMeta, type FieldDef } from '../services/wfx-kit.js';

/**
 * Native app steps without Composio, part 1 – work tools: Slack (bot token, post to a channel), Microsoft Teams (webhook),
 * Trello (card), Asana (task), ClickUp (task), Notion (database item, with the existing Notion token), Airtable (create/update
 * record), Google Sheets (append/update row, through the existing Google connection) and Google Calendar (create event, through
 * a connected calendar). Credentials: Apps → Direct connections (or a Nango integration for OAuth). Docs: docs/workflow-actions.md#apps.
 */

/** An optional due date for task tools: a date text, or "in N days". */
function dueOf(app: App, run: any, step: any, vars: Record<string, any>): Date | null {
  const tz = tzOf(app, run.location_id);
  const raw = text(step.due, vars).trim();
  if (raw) {
    const d = parseDate(raw, tz);
    if (!d) throw new Error(`Due date “${raw.slice(0, 30)}” is not a date`);
    return d;
  }
  if (step.due_in_days !== undefined && String(step.due_in_days).trim() !== '') return addToDate(new Date(), Number(step.due_in_days) || 0, 'days', tz);
  return null;
}

const DUE_FIELDS: FieldDef[] = [
  { key: 'due', label: "Due on", type: 'text', placeholder: '2026-12-01  ·  {{var.due_date}}', help: 'A date or a placeholder; leave blank for no deadline.' },
  { key: 'due_in_days', label: 'or in … days', type: 'number' },
];

// --- Notion database items (pure) ------------------------------------------------------------------

type NotionProp = { type: string; name?: string };

/** A value written for a Notion property of the given type (Notion's API shape), or throws for types that cannot be filled. */
export function notionValue(prop: NotionProp, raw: string, name: string): unknown {
  const v = raw.trim();
  const list = () => v.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
  switch (prop.type) {
    case 'title':
      return { title: [{ text: { content: raw.slice(0, 2000) } }] };
    case 'rich_text':
      return { rich_text: [{ text: { content: raw.slice(0, 2000) } }] };
    case 'number': {
      const n = parseNumber(v);
      if (Number.isNaN(n)) throw new Error(`Notion property “${name}”: “${v.slice(0, 30)}” is not a number`);
      return { number: n };
    }
    case 'select':
      return v ? { select: { name: v.slice(0, 100) } } : { select: null };
    case 'status':
      return { status: { name: v.slice(0, 100) } };
    case 'multi_select':
      return { multi_select: list().map((x) => ({ name: x.slice(0, 100) })) };
    case 'checkbox':
      return { checkbox: /^(1|true|ja|yes|an|on|x)$/i.test(v) };
    case 'date':
      return v ? { date: { start: v.slice(0, 40) } } : { date: null };
    case 'email':
      return { email: v || null };
    case 'phone_number':
      return { phone_number: v || null };
    case 'url':
      return { url: v || null };
    default:
      throw new Error(`Notion property “${name}” (type ${prop.type}) cannot be filled here`);
  }
}

/** Notion `properties` from the step's rows, using the database schema for the types (names match ignoring case). */
export function notionProperties(schema: Record<string, NotionProp>, rows: { property: string; value: string }[], title?: string): Record<string, unknown> {
  const byLower = new Map(Object.entries(schema).map(([n, p]) => [n.toLowerCase(), n] as const));
  const out: Record<string, unknown> = {};
  if (title !== undefined && title !== '') {
    const t = Object.entries(schema).find(([, p]) => p.type === 'title');
    if (!t) throw new Error("The database has no title column");
    out[t[0]] = notionValue(t[1], title, t[0]);
  }
  for (const r of rows) {
    const real = byLower.get(String(r.property).trim().toLowerCase());
    if (!real) throw new Error(`The Notion database has no column “${String(r.property).slice(0, 40)}” (present: ${Object.keys(schema).slice(0, 8).join(', ')})`);
    out[real] = notionValue(schema[real], String(r.value ?? ''), real);
  }
  return out;
}

// --- Airtable / Sheets helpers (pure) --------------------------------------------------------------

/** `{Feld}="wert"` for filterByFormula, with quotes in the value escaped. */
export function airtableMatch(field: string, value: string): string {
  const f = field.replace(/[{}]/g, '').trim();
  return `{${f}}="${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Column letters to a 0-based index (A=0, Z=25, AA=26). */
export function colIndex(letters: string): number {
  const s = letters.trim().toUpperCase();
  if (!/^[A-Z]{1,3}$/.test(s)) throw new Error(`“${letters}” is not a column (A, B, … AA)`);
  return [...s].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
}
export const colLetters = (i: number): string => {
  let n = i + 1;
  let s = '';
  while (n > 0) {
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};
/** A1 range with a quoted sheet name. */
export const a1 = (sheet: string, range: string) => (sheet ? `'${sheet.replace(/'/g, "''")}'!${range}` : range);

// --- Slack -----------------------------------------------------------------------------------------

const SLACK_ERRORS: Record<string, string> = {
  channel_not_found: 'Channel not found. Check the name (#channel) or channel ID.',
  not_in_channel: 'The bot is not in this channel. Invite it with “/invite @YourBot”.',
  invalid_auth: "Invalid token",
  token_revoked: 'The token has been revoked.',
  account_inactive: 'The account is deactivated.',
  missing_scope: 'The bot is missing the chat:write permission (use chat:write.public for public channels it has not joined).',
  is_archived: 'The channel is archived.',
  msg_too_long: 'The message is too long.',
  no_text: "No text",
  ratelimited: 'Too many requests. Try again later.',
};

const slackSpec: AppSpec = { name: 'Slack', base: () => 'https://slack.com/api', headers: (c): Record<string, string> => (c.token ? { authorization: `Bearer ${c.token}` } : {}) };

// --- Trello / Asana / ClickUp ---------------------------------------------------------------------

const trelloSpec: AppSpec = { name: 'Trello', base: () => 'https://api.trello.com/1', query: (c): Record<string, string> => (c.api_key && c.token ? { key: c.api_key, token: c.token } : {}), nangoPrefix: '/1' };
const asanaSpec: AppSpec = { name: 'Asana', base: () => 'https://app.asana.com/api/1.0', headers: (c): Record<string, string> => (c.token ? { authorization: `Bearer ${c.token}` } : {}), nangoPrefix: '/api/1.0' };
const clickupSpec: AppSpec = { name: 'ClickUp', base: () => 'https://api.clickup.com/api/v2', headers: (c): Record<string, string> => (c.token ? { authorization: c.token } : {}), nangoPrefix: '/api/v2' };
const airtableSpec: AppSpec = { name: 'Airtable', base: () => 'https://api.airtable.com/v0', headers: (c): Record<string, string> => (c.token ? { authorization: `Bearer ${c.token}` } : {}), nangoPrefix: '/v0' };

const needToken = (cfg: ConnectorConfig, what: string) => {
  if (!usesNango(cfg) && !cfg.token) throw new Error(`${what}: token is missing (Apps → Direct connections)`);
};

export const connectorAppsWorkModule: Module = {
  name: 'connector-apps-work',
  register(app) {
    const metas: ActionMeta[] = [];
    const meta = (m: ReturnType<typeof appMeta>) => void metas.push(m);
    const loc = (run: any) => run.location_id as string;

    // ---- Slack bot ----------------------------------------------------------------------------
    registerConnector(app, {
      key: 'slack_bot',
      name: 'Slack (bot token)',
      category: 'Communication',
      icon: 'slack',
      description: 'Post messages to any Slack channel with a bot token instead of a separate webhook URL for each channel.',
      credentials: 'Add a Slack app bot token (xoxb-…) with chat:write under Apps → Direct connections. A default channel is optional.',
      guide: ['At api.slack.com/apps, create an app, open OAuth & Permissions, add the chat:write bot token scope (and chat:write.public for channels the bot has not joined), then install the app.', 'Paste the Bot User OAuth Token (xoxb-…) here. You can also set a default channel such as #sales.', 'In a workflow, choose “Slack: message to channel” and enter a channel and message with placeholders.'],
      fields: [
        { key: 'token', label: 'Bot token', secret: true, max: 200, pattern: /^xox[bp]-[\w-]{10,}$/, patternHint: 'Slack bot tokens start with xoxb-', placeholder: 'xoxb-…' },
        { key: 'default_channel', label: 'Default channel', max: 100, placeholder: '#sales or C0123456', help: 'Enter a channel name with # or the channel ID.' },
        NANGO_FIELD,
      ],
      steps: ["Slack: message to channel"],
      test: async (a, cfg) => {
        needToken(cfg, 'Slack');
        const r = await appCall(a, '', cfg, slackSpec, { method: 'POST', path: '/auth.test', body: {} });
        if (!r.data?.ok) throw new Error(`Slack: ${SLACK_ERRORS[r.data?.error] ?? r.data?.error ?? 'Invalid response'}`);
        return `Connected as ${String(r.data.user ?? 'Bot')} in ${String(r.data.team ?? 'Slack')}`;
      },
      actions: {
        slack_post_message: async (a, cfg, run, step, vars) => {
          needToken(cfg, 'Slack');
          const channel = text(step.channel, vars).trim() || cfg.default_channel;
          if (!channel) throw new Error("Channel is missing (in the step or as the default channel)");
          const body = (step.title ? `*${text(step.title, vars).trim()}*\n` : '') + text(step.text, vars);
          if (!body.trim()) throw new Error("No text");
          const r = await appCall(a, loc(run), cfg, slackSpec, { method: 'POST', path: '/chat.postMessage', body: { channel, text: body.slice(0, 3900), unfurl_links: !!step.unfurl, ...(step.thread_ts ? { thread_ts: text(step.thread_ts, vars) } : {}) } });
          if (!r.data?.ok) throw new Error(`Slack: ${SLACK_ERRORS[r.data?.error] ?? r.data?.error ?? 'Invalid response'}`);
          return setVars({ result: `Slack: posted to ${channel}`, output: { ts: r.data.ts, channel: r.data.channel } }, { slack_ts: r.data.ts, slack_channel: r.data.channel });
        },
      },
    });
    meta(appMeta('Slack', { type: 'slack_post_message', label: "Slack: message to channel", summary: 'Post a message to a Slack channel using a bot token.', doc: 'Enter a channel name such as #sales or an ID. Leave it blank to use the connection default. Add a message with placeholders and an optional bold title. Set a thread timestamp to reply in an existing thread (use {{var.slack_ts}} from an earlier message). The bot must be in the channel or have chat:write.public. For simple notifications, use the “Send notification to Slack/Discord” webhook action.', icon: 'slack', needs: 'Apps → Direct connections → Slack (bot token)', keywords: 'slack channel chat message bot', fields: [{ key: 'channel', label: "Channel", type: 'text', placeholder: '#sales' }, { key: 'title', label: 'Title (bold)', type: 'text' }, { key: 'text', label: 'Message', type: 'textarea', default: 'New lead: {{contact.name}} ({{contact.email}})', required: true }, { key: 'thread_ts', label: 'Reply in thread (timestamp)', type: 'text', placeholder: '{{var.slack_ts}}' }, { key: 'unfurl', label: 'Show link previews', type: 'bool' }], provides: ['var.slack_ts', 'var.slack_channel'], sample: { channel: '#sales', text: 'New lead: {{contact.name}}' } }));

    // ---- Microsoft Teams --------------------------------------------------------------------------
    const TEAMS = /^https:\/\/(?:[\w-]+\.webhook\.office\.com\/webhook(?:b2|2)?\/|outlook\.office\.com\/webhook\/|[\w.-]+\.logic\.azure\.com(?::443)?\/workflows\/|[\w.-]+\.powerplatform\.com(?::443)?\/powerautomate\/automations\/)[\w@./?=&%+~:,-]{10,800}$/;
    const teamsCard = (title: string, body: string, link?: { title: string; url: string }) => ({
      type: 'message',
      attachments: [
        {
          contentType: 'application/vnd.microsoft.card.adaptive',
          contentUrl: null,
          content: {
            $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
            type: 'AdaptiveCard',
            version: '1.4',
            body: [...(title ? [{ type: 'TextBlock', text: title.slice(0, 200), weight: 'Bolder', size: 'Medium', wrap: true }] : []), { type: 'TextBlock', text: body.slice(0, 3800) || ' ', wrap: true }],
            ...(link ? { actions: [{ type: 'Action.OpenUrl', title: link.title.slice(0, 40) || "Open", url: link.url }] } : {}),
          },
        },
      ],
    });
    const teamsPost = async (a: App, url: string, title: string, body: string, link?: { title: string; url: string }) => {
      if (!TEAMS.test(url)) throw new Error("Invalid Teams webhook URL (expected: …webhook.office.com/… or the URL from a Workflows webhook)");
      const r = await connectorFetch(a)(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(teamsCard(title, body, link)), timeoutMs: 15_000, maxBytes: 64 * 1024 });
      if (!r.ok) {
        const detail = (await r.text()).slice(0, 140);
        if (r.status === 404 || r.status === 410) throw new Error(`Teams: the webhook no longer exists (${r.status}); enter a new URL`);
        throw new Error(`Teams answers ${r.status}${detail ? `: ${detail}` : ''}`);
      }
    };
    registerConnector(app, {
      key: 'teams',
      name: 'Microsoft Teams (webhook)',
      category: 'Communication',
      icon: 'chat',
      description: 'Post a card to a Teams channel through a Workflows or incoming webhook.',
      credentials: 'Add the channel webhook URL under Apps → Direct connections. Find it in Teams under the channel Workflows menu.',
      guide: ['In the Teams channel, open the menu → Workflows and create “Post to a channel when a webhook request is received” (or use the Incoming Webhook connector if it is still available).', 'Paste the generated URL here and select “Test connection”.', 'In a workflow, choose “Teams: message to channel”.'],
      fields: [{ key: 'webhook_url', label: "Webhook URL", secret: true, required: true, max: 900, pattern: TEAMS, patternHint: 'Enter a Teams webhook URL (…webhook.office.com/… or a Workflows URL)', placeholder: 'https://…webhook.office.com/…' }],
      steps: ["Teams: message to channel"],
      test: async (a, cfg) => {
        await teamsPost(a, cfg.webhook_url, 'HyperLevel', 'Connection test successful ✓');
        return 'Test message sent';
      },
      actions: {
        teams_post: async (a, cfg, _run, step, vars) => {
          const url = text(step.webhook_url, vars).trim() || cfg.webhook_url;
          const body = text(step.text, vars);
          if (!body.trim() && !step.title) throw new Error("No text");
          const link = step.link_url ? { title: text(step.link_title, vars) || "Open", url: text(step.link_url, vars) } : undefined;
          if (link && !/^https:\/\//.test(link.url)) throw new Error("The link must start with https://");
          await teamsPost(a, url, text(step.title, vars), body, link);
          return 'Teams: sent';
        },
      },
    });
    meta(appMeta('Microsoft Teams', { type: 'teams_post', label: "Teams: message to channel", summary: 'Post a card with a title, message, and optional link to a Teams channel.', doc: 'Uses the connection webhook URL, or another URL for a different channel. Add a title and message with placeholders. An optional button opens an HTTPS link, such as a CRM contact.', icon: 'chat', needs: 'Apps → Direct connections → Microsoft Teams', keywords: 'teams microsoft channel chat webhook', fields: [{ key: 'title', label: "Title", type: 'text', default: 'New lead' }, { key: 'text', label: 'Message', type: 'textarea', default: '{{contact.name}} ({{contact.email}})', required: true }, { key: 'link_title', label: "Button text", type: 'text', default: "Open" }, { key: 'link_url', label: 'Button link (https)', type: 'text' }, { key: 'webhook_url', label: 'Other webhook URL (optional)', type: 'text' }], sample: { title: 'New lead', text: '{{contact.name}}' } }));

    // ---- Trello ---------------------------------------------------------------------------------
    registerConnector(app, {
      key: 'trello',
      name: 'Trello',
      category: 'Productivity',
      icon: 'kanban',
      description: 'Create Trello cards, for example one card for each new order.',
      credentials: 'Add the API key and token from trello.com/power-ups/admin under Apps → Direct connections. A default list ID is optional.',
      guide: ['At trello.com/power-ups/admin, create a Power-Up and generate an API key and token.', 'Enter the key and token here. Find the list ID in a card JSON file (…/c/…​.json → idList) or through the Trello API.', 'In a workflow, choose “Trello: create card”.'],
      fields: [
        { key: 'api_key', label: 'API key', max: 100, pattern: /^[a-f0-9]{32}$/i, patternHint: 'The key has 32 characters (0–9, a–f)' },
        { key: 'token', label: 'Token', secret: true, max: 200, pattern: /^[\w-]{30,200}$/ },
        { key: 'default_list_id', label: 'Default list (ID)', max: 40, pattern: /^[a-f0-9]{24}$/i, patternHint: 'List IDs have 24 characters' },
        NANGO_FIELD,
      ],
      steps: ["Trello: create card"],
      test: async (a, cfg) => {
        if (!usesNango(cfg) && !(cfg.api_key && cfg.token)) throw new Error("Trello: enter the API key and token");
        const r = await appCall(a, '', cfg, trelloSpec, { path: '/members/me', query: { fields: 'username,fullName' } });
        return `Connected as ${String(r.data?.fullName || r.data?.username || 'Trello')}`;
      },
      actions: {
        trello_create_card: async (a, cfg, run, step, vars) => {
          if (!usesNango(cfg) && !(cfg.api_key && cfg.token)) throw new Error("Trello: API key and token are missing (Apps → Direct connections)");
          const list = text(step.list_id, vars).trim() || cfg.default_list_id;
          if (!list) throw new Error("List is missing (in the step or as the default list)");
          const name = requireText(text(step.name, vars), 'Card title');
          const due = dueOf(a, run, step, vars);
          const r = await appCall(a, loc(run), cfg, trelloSpec, { method: 'POST', path: '/cards', query: { idList: list, name: name.slice(0, 16000), desc: text(step.desc, vars).slice(0, 16000), due: due?.toISOString(), idLabels: text(step.labels, vars).replace(/\s+/g, ''), pos: step.pos === 'bottom' ? 'bottom' : 'top' } });
          const out = setVars({ result: `Trello card created: ${name.slice(0, 50)}`, output: { id: r.data?.id, url: r.data?.shortUrl } }, { trello_card_id: r.data?.id, trello_card_url: r.data?.shortUrl });
          return saveResult(out, step, r.data?.shortUrl);
        },
      },
    });
    meta(appMeta('Trello', { type: 'trello_create_card', label: "Trello: create card", summary: 'Create a card in a Trello list.', doc: 'Leave the list ID blank to use the connection default. Add a title and description with placeholders, plus an optional due date and comma-separated label IDs. The action provides {{var.trello_card_url}} and {{var.trello_card_id}}.', icon: 'kanban', needs: 'Apps → Direct connections → Trello', keywords: 'trello card board kanban', fields: [{ key: 'list_id', label: 'List (ID)', type: 'text' }, { key: 'name', label: "Title", type: 'text', default: '{{contact.name}} – Order', required: true }, { key: 'desc', label: "Description", type: 'textarea', default: '{{contact.email}}\n{{contact.phone}}' }, ...DUE_FIELDS, { key: 'labels', label: 'Label IDs (comma-separated)', type: 'text' }, { key: 'pos', label: "Position", type: 'select', options: [['top', "Top"], ['bottom', "Bottom"]], default: 'top' }, MAP_FIELD], provides: ['var.trello_card_url', 'var.trello_card_id'], sample: { name: '{{contact.name}} – Order', due_in_days: 7 } }));

    // ---- Asana ----------------------------------------------------------------------------------
    registerConnector(app, {
      key: 'asana',
      name: 'Asana',
      category: 'Productivity',
      icon: 'tasks',
      description: 'Create tasks in Asana projects.',
      credentials: 'Add a personal access token from app.asana.com/0/my-apps under Apps → Direct connections. A default project and workspace are optional.',
      guide: ['At app.asana.com, open your profile photo → My Settings → Apps → Personal access tokens and create a token.', 'Enter the token here. Find the project ID (gid) in the project URL: …/0/<project-gid>/list.', 'In a workflow, choose “Asana: create task”.'],
      fields: [
        { key: 'token', label: 'Access token', secret: true, max: 200, pattern: /^[\w/.:-]{20,200}$/ },
        { key: 'default_project_gid', label: 'Default project (gid)', max: 30, pattern: /^\d{5,30}$/, patternHint: 'Digits only' },
        { key: 'workspace_gid', label: 'Workspace (gid, only without a project)', max: 30, pattern: /^\d{5,30}$/, patternHint: 'Digits only' },
        NANGO_FIELD,
      ],
      steps: ["Asana: create task"],
      test: async (a, cfg) => {
        needToken(cfg, 'Asana');
        const r = await appCall(a, '', cfg, asanaSpec, { path: '/users/me' });
        return `Connected as ${String(r.data?.data?.name ?? 'Asana')}`;
      },
      actions: {
        asana_create_task: async (a, cfg, run, step, vars) => {
          needToken(cfg, 'Asana');
          const project = text(step.project_gid, vars).trim() || cfg.default_project_gid;
          if (!project && !cfg.workspace_gid) throw new Error("Project or workspace is missing");
          const name = requireText(text(step.name, vars), 'Task title');
          const due = dueOf(a, run, step, vars);
          const data: Record<string, unknown> = { name: name.slice(0, 1000), notes: text(step.notes, vars).slice(0, 60_000), ...(project ? { projects: [project] } : { workspace: cfg.workspace_gid }) };
          if (due) data.due_on = ymdInTz(due, tzOf(a, run.location_id));
          const who = text(step.assignee, vars).trim();
          if (who) data.assignee = who;
          const r = await appCall(a, loc(run), cfg, asanaSpec, { method: 'POST', path: '/tasks', body: { data } });
          const gid = r.data?.data?.gid;
          const url = r.data?.data?.permalink_url;
          return saveResult(setVars({ result: `Asana task created: ${name.slice(0, 50)}`, output: { gid, url } }, { asana_task_gid: gid, asana_task_url: url }), step, url);
        },
      },
    });
    meta(appMeta('Asana', { type: 'asana_create_task', label: "Asana: create task", summary: 'Create a task in an Asana project.', doc: 'Leave the project (gid) blank to use the default project. Add a title and notes with placeholders, a due date, and an assignee as “me”, an email address, or a gid. Provides {{var.asana_task_url}}.', icon: 'tasks', needs: 'Apps → Direct connections → Asana', keywords: 'asana task project', fields: [{ key: 'project_gid', label: 'Project (gid)', type: 'text' }, { key: 'name', label: "Title", type: 'text', default: 'Call {{contact.name}}', required: true }, { key: 'notes', label: "Notes", type: 'textarea', default: '{{contact.email}}\n{{contact.phone}}' }, ...DUE_FIELDS, { key: 'assignee', label: "Assignee", type: 'text', placeholder: 'me  ·  name@company.com' }, MAP_FIELD], provides: ['var.asana_task_url', 'var.asana_task_gid'], sample: { name: 'Call {{contact.name}}', due_in_days: 2, assignee: 'me' } }));

    // ---- ClickUp --------------------------------------------------------------------------------
    registerConnector(app, {
      key: 'clickup',
      name: 'ClickUp',
      category: 'Productivity',
      icon: 'tasks',
      description: 'Create tasks in ClickUp lists.',
      credentials: 'Add a personal API token under Apps → Direct connections. Create it in ClickUp under Settings → Apps; tokens start with pk_. A default list is optional.',
      guide: ['In ClickUp, open your avatar → Settings → Apps and create an API token (pk_…).', 'Find the list ID in the list URL or with “Copy link” (…/li/<id>).', 'In a workflow, choose “ClickUp: create task”.'],
      fields: [
        { key: 'token', label: 'API token', secret: true, max: 200, pattern: /^[\w.-]{20,200}$/ },
        { key: 'default_list_id', label: 'Default list (ID)', max: 30, pattern: /^\d{5,20}$/, patternHint: 'Digits only' },
        NANGO_FIELD,
      ],
      steps: ["ClickUp: create task"],
      test: async (a, cfg) => {
        needToken(cfg, 'ClickUp');
        const r = await appCall(a, '', cfg, clickupSpec, { path: '/user' });
        return `Connected as ${String(r.data?.user?.username ?? 'ClickUp')}`;
      },
      actions: {
        clickup_create_task: async (a, cfg, run, step, vars) => {
          needToken(cfg, 'ClickUp');
          const list = text(step.list_id, vars).trim() || cfg.default_list_id;
          if (!list || !/^\d{3,20}$/.test(list)) throw new Error("List missing or invalid (digits only)");
          const name = requireText(text(step.name, vars), 'Task title');
          const due = dueOf(a, run, step, vars);
          const body: Record<string, unknown> = { name: name.slice(0, 1000), description: text(step.description, vars).slice(0, 60_000) };
          if (due) (body.due_date = due.getTime()), (body.due_date_time = true);
          const prio = Number(step.priority);
          if (prio >= 1 && prio <= 4) body.priority = prio;
          const assignees = text(step.assignees, vars).split(/[,\s]+/).filter((x) => /^\d+$/.test(x)).map(Number);
          if (assignees.length) body.assignees = assignees;
          const tags = text(step.tags, vars).split(',').map((x) => x.trim()).filter(Boolean);
          if (tags.length) body.tags = tags;
          const r = await appCall(a, loc(run), cfg, clickupSpec, { method: 'POST', path: `/list/${list}/task`, body });
          return saveResult(setVars({ result: `ClickUp task created: ${name.slice(0, 50)}`, output: { id: r.data?.id, url: r.data?.url } }, { clickup_task_id: r.data?.id, clickup_task_url: r.data?.url }), step, r.data?.url);
        },
      },
    });
    meta(appMeta('ClickUp', { type: 'clickup_create_task', label: "ClickUp: create task", summary: 'Create a task in a ClickUp list.', doc: 'Leave the list ID blank to use the default list. Set a priority from 1 (urgent) to 4 (low), assignees as user IDs, and tags separated by commas. Provides {{var.clickup_task_url}}.', icon: 'tasks', needs: 'Apps → Direct connections → ClickUp', keywords: 'clickup task list', fields: [{ key: 'list_id', label: 'List (ID)', type: 'text' }, { key: 'name', label: "Title", type: 'text', default: 'New task: {{contact.name}}', required: true }, { key: 'description', label: "Description", type: 'textarea' }, ...DUE_FIELDS, { key: 'priority', label: "Priority", type: 'select', options: [['', 'None'], ['1', "Urgent"], ['2', 'High'], ['3', 'Normal'], ['4', "Low"]] }, { key: 'assignees', label: 'Assignees (user IDs)', type: 'text' }, { key: 'tags', label: 'Tags', type: 'text' }, MAP_FIELD], provides: ['var.clickup_task_url', 'var.clickup_task_id'], sample: { name: 'New task: {{contact.name}}', priority: '2' } }));

    // ---- Airtable -------------------------------------------------------------------------------
    registerConnector(app, {
      key: 'airtable',
      name: 'Airtable',
      category: 'Data',
      icon: 'csv',
      description: 'Create or update records in Airtable tables.',
      credentials: 'Add a personal access token with data.records:read and data.records:write, plus the base ID (app…), under Apps → Direct connections.',
      guide: ['At airtable.com/create/tokens, create a token with data.records:read and data.records:write access to your base.', 'Find the base ID (app…) in the base URL or API documentation.', 'In a workflow, choose “Airtable: create or update record”.'],
      fields: [
        { key: 'token', label: 'Personal Access Token', secret: true, max: 300, pattern: /^pat[\w.-]{20,300}$/, patternHint: 'Airtable-Tokens beginnen mit pat', placeholder: 'pat…' },
        { key: 'base_id', label: 'Default base (ID)', max: 30, pattern: /^app[A-Za-z0-9]{10,20}$/, patternHint: 'Base IDs start with app' },
        NANGO_FIELD,
      ],
      steps: ["Airtable: create record", "Airtable: update record"],
      test: async (a, cfg) => {
        needToken(cfg, 'Airtable');
        const r = await appCall(a, '', cfg, airtableSpec, { path: '/meta/whoami' });
        return `Connected (${String(r.data?.email ?? r.data?.id ?? 'Airtable')})`;
      },
      actions: {
        airtable_create_record: async (a, cfg, run, step, vars) => {
          needToken(cfg, 'Airtable');
          const base = text(step.base_id, vars).trim() || cfg.base_id;
          if (!base) throw new Error("Base is missing (in the step or as the default base)");
          const table = requireText(text(step.table, vars), 'Table');
          const fields = airtableFields(step.rows, vars);
          const r = await appCall(a, loc(run), cfg, airtableSpec, { method: 'POST', path: `/${base}/${encodeURIComponent(table)}`, body: { fields, typecast: true } });
          return saveResult(setVars({ result: `Airtable: created record ${r.data?.id ?? ''}`, output: { id: r.data?.id, fields: r.data?.fields } }, { airtable_record_id: r.data?.id }), step, r.data?.id);
        },
        airtable_update_record: async (a, cfg, run, step, vars) => {
          needToken(cfg, 'Airtable');
          const base = text(step.base_id, vars).trim() || cfg.base_id;
          if (!base) throw new Error("Base is missing (in the step or as the default base)");
          const table = requireText(text(step.table, vars), 'Table');
          const fields = airtableFields(step.rows, vars);
          let id = text(step.record_id, vars).trim();
          if (!id) {
            const field = requireText(text(step.match_field, vars), 'Search field');
            const value = requireText(text(step.match_value, vars), 'Search value');
            const f = await appCall(a, loc(run), cfg, airtableSpec, { path: `/${base}/${encodeURIComponent(table)}`, query: { filterByFormula: airtableMatch(field, value), maxRecords: 1 } });
            id = String(f.data?.records?.[0]?.id ?? '');
            if (!id) {
              if (!step.create_if_missing) return { result: `Airtable: no record found with ${field} = ${value.slice(0, 40)}`, vars: { airtable_found: false } };
              const c = await appCall(a, loc(run), cfg, airtableSpec, { method: 'POST', path: `/${base}/${encodeURIComponent(table)}`, body: { fields: { ...fields, [field]: value }, typecast: true } });
              return saveResult(setVars({ result: `Airtable: created new record ${c.data?.id ?? ''}`, output: { id: c.data?.id } }, { airtable_record_id: c.data?.id, airtable_found: false }), step, c.data?.id);
            }
          }
          const r = await appCall(a, loc(run), cfg, airtableSpec, { method: 'PATCH', path: `/${base}/${encodeURIComponent(table)}/${encodeURIComponent(id)}`, body: { fields, typecast: true } });
          return saveResult(setVars({ result: `Airtable: updated record ${r.data?.id ?? id}`, output: { id: r.data?.id ?? id, fields: r.data?.fields } }, { airtable_record_id: r.data?.id ?? id, airtable_found: true }), step, r.data?.id ?? id);
        },
      },
    });
    const airtableRows: FieldDef = { key: 'rows', label: "Fields", type: 'rows', addLabel: "+ Field", rows: [{ key: 'field', label: 'Feldname in Airtable', type: 'text' }, { key: 'value', label: "Value", type: 'text', placeholder: '{{contact.email}}' }] };
    meta(appMeta('Airtable', { type: 'airtable_create_record', label: "Airtable: create record", summary: 'Create a record in an Airtable table.', doc: 'Leave the base blank to use the connection default. Enter a table name or ID. Add each field using its exact column name and a value with placeholders; Airtable converts values to the appropriate type. Provides {{var.airtable_record_id}}.', icon: 'csv', needs: 'Apps → Direct connections → Airtable', keywords: 'airtable database table record', fields: [{ key: 'base_id', label: 'Base (ID)', type: 'text' }, { key: 'table', label: 'Table', type: 'text', required: true, placeholder: 'Leads' }, airtableRows, MAP_FIELD], provides: ['var.airtable_record_id'], sample: { table: 'Leads', rows: [{ field: 'Email', value: '{{contact.email}}' }, { field: 'Name', value: '{{contact.name}}' }] } }));
    meta(appMeta('Airtable', { type: 'airtable_update_record', label: "Airtable: update record", summary: 'Update an Airtable record by ID or by searching a field, optionally creating it if missing.', doc: 'Enter a record ID (recXXXX, for example {{var.airtable_record_id}}) or a search field and value. The first match is updated. “Create if not found” performs an upsert. {{var.airtable_found}} indicates whether a record was found.', icon: 'csv', needs: 'Apps → Direct connections → Airtable', keywords: 'airtable update upsert', fields: [{ key: 'base_id', label: 'Base (ID)', type: 'text' }, { key: 'table', label: 'Table', type: 'text', required: true }, { key: 'record_id', label: 'Record ID', type: 'text', placeholder: '{{var.airtable_record_id}}' }, { key: 'match_field', label: 'Or search field', type: 'text', default: 'Email' }, { key: 'match_value', label: 'Search value', type: 'text', default: '{{contact.email}}' }, { key: 'create_if_missing', label: 'Create if not found', type: 'bool' }, airtableRows, MAP_FIELD], provides: ['var.airtable_record_id', 'var.airtable_found'], sample: { table: 'Leads', match_field: 'Email', match_value: '{{contact.email}}', rows: [{ field: 'Status', value: 'Customer' }], create_if_missing: true } }));

    // ---- Notion database item (uses the Notion token of the "Notion" connection) ------------------
    const notion = async (a: App, token: string, method: string, path: string, body?: unknown) =>
      readJson(await connectorFetch(a)(`https://api.notion.com/v1${path}`, { method, headers: { authorization: `Bearer ${token}`, 'notion-version': NOTION_VERSION, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), timeoutMs: 20_000, maxBytes: 1024 * 1024 }), 'Notion');
    const notionCreate = async (run: any, step: any, vars: Record<string, any>) => {
      const cfg = app.services.connectorConfig?.(run.location_id, 'notion') as ConnectorConfig | null;
      if (!cfg?.token) throw new Error("Notion is not set up in this sub-account (Apps → Direct connections → Notion).");
      const dbId = notionPageId(text(step.database_id, vars));
      if (!dbId) throw new Error("Database link or ID missing or invalid");
      const db = await notion(app, cfg.token, 'GET', `/databases/${dbId}`);
      const rows = rowsOf<{ property: string; value: string }>(step.rows, ['property']).map((r) => ({ property: r.property, value: text(r.value, vars) }));
      const props = notionProperties(db?.properties ?? {}, rows, step.title ? text(step.title, vars) : undefined);
      const page = await notion(app, cfg.token, 'POST', '/pages', { parent: { database_id: dbId }, properties: props });
      return saveResult(setVars({ result: `Notion: item created${page?.url ? ` (${String(page.url).slice(0, 80)})` : ''}`, output: { id: page?.id, url: page?.url } }, { notion_page_id: page?.id, notion_page_url: page?.url }), step, page?.url);
    };
    meta(appMeta('Notion', { type: 'notion_create_item', label: "Notion: create database item", summary: 'Create a page in a Notion database.', doc: 'Enter a database link or ID and share the database with your integration (Notion → ••• → Connections). The title fills the title property. Add other properties by name in the rows below (text, number, select, multi-select, status, checkbox, date, email, phone, or URL). Provides {{var.notion_page_url}}.', icon: 'doc', needs: 'Apps → Direct connections → Notion (token)', keywords: 'notion database page item', fields: [{ key: 'database_id', label: 'Database (link or ID)', type: 'text', required: true }, { key: 'title', label: "Title", type: 'text', default: '{{contact.name}}' }, { key: 'rows', label: 'Additional properties', type: 'rows', addLabel: "+ Property", rows: [{ key: 'property', label: "Property", type: 'text' }, { key: 'value', label: "Value", type: 'text' }] }, MAP_FIELD], provides: ['var.notion_page_url', 'var.notion_page_id'], sample: { database_id: 'https://www.notion.so/…', title: '{{contact.name}}', rows: [{ property: 'Email', value: '{{contact.email}}' }] } }));

    // ---- Google Sheets (through the existing Google connection) ---------------------------------
    const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
    const sheetsCall = (run: any, method: string, url: string, body?: unknown) => {
      const api = app.services.sheetsApi as ((loc: string, method: string, url: string, body?: unknown) => Promise<any>) | undefined;
      if (!api) throw new Error("Google Sheets is not available");
      return api(run.location_id, method, url, body).catch((e: Error) => {
        throw new Error(e.message);
      });
    };
    const sheetOf = (step: any, vars: Record<string, any>) => {
      const id = spreadsheetId(text(step.spreadsheet, vars));
      if (!id) throw new Error("Sheet link or ID missing or invalid");
      return { id, tab: text(step.sheet, vars).trim() };
    };
    const cell = (v: string) => v.slice(0, 5000);
    meta(appMeta('Google Sheets', { type: 'gsheets_append_row', label: "Google Sheets: append row", summary: 'Append a row to a Google spreadsheet.', doc: 'Uses the sub-account Google connection (Apps → Direct connections → Google Sheets → “Connect to Google”). Enter a spreadsheet link or ID and optionally a tab. Values in each row are placed in columns from left to right (A, B, C …). Text starting with “=” is saved as text, not a formula.', icon: 'csv', needs: 'Apps → Direct connections → Google Sheets (connect to Google)', keywords: 'google sheets spreadsheet append row', fields: [{ key: 'spreadsheet', label: 'Spreadsheet (link or ID)', type: 'text', required: true }, { key: 'sheet', label: "Tab", type: 'text', placeholder: 'Sheet1 (blank = first tab)' }, { key: 'columns', label: 'Columns (left to right)', type: 'rows', addLabel: "+ Column", rows: [{ key: 'value', label: "Value", type: 'text', placeholder: '{{contact.email}}' }] }], provides: ['var.sheet_range'], sample: { spreadsheet: 'https://docs.google.com/spreadsheets/d/…', columns: [{ value: '{{contact.name}}' }, { value: '{{contact.email}}' }, { value: '{{contact.custom.budget}}' }] } }));
    meta(appMeta('Google Sheets', { type: 'gsheets_update_row', label: "Google Sheets: update row", summary: 'Find a row by a column value and update cells, or append a new row.', doc: 'Enter a search column (for example B) and value (for example {{contact.email}}); the first match is updated, ignoring case. Specify each target column by letter and its new value. “Append if not found” performs an upsert: the new row receives the specified cell values and the search value.', icon: 'csv', needs: 'Apps → Direct connections → Google Sheets (connect to Google)', keywords: 'google sheets spreadsheet update row upsert search', fields: [{ key: 'spreadsheet', label: 'Spreadsheet (link or ID)', type: 'text', required: true }, { key: 'sheet', label: "Tab", type: 'text' }, { key: 'key_column', label: 'Search column', type: 'text', default: 'A', required: true }, { key: 'key_value', label: 'Search value', type: 'text', default: '{{contact.email}}', required: true }, { key: 'cells', label: 'Set cells', type: 'rows', addLabel: '+ Cell', rows: [{ key: 'column', label: "Column", type: 'text', placeholder: 'C' }, { key: 'value', label: "Value", type: 'text' }] }, { key: 'append_if_missing', label: 'Append if not found', type: 'bool' }], provides: ['var.sheet_row'], sample: { key_column: 'B', key_value: '{{contact.email}}', cells: [{ column: 'C', value: 'Customer' }], append_if_missing: true } }));

    const sheetsActions = {
      gsheets_append_row: async (run: any, step: any, vars: Record<string, any>) => {
        const { id, tab } = sheetOf(step, vars);
        const values = (Array.isArray(step.columns) ? step.columns : []).slice(0, 100).map((c: any) => cell(text(c?.value, vars)));
        if (!values.some((v: string) => v !== '')) throw new Error("No columns given");
        const range = a1(tab, 'A1');
        const r = await sheetsCall(run, 'POST', `${SHEETS}/${id}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { majorDimension: 'ROWS', values: [values] });
        const where = String(r?.updates?.updatedRange ?? '');
        return setVars({ result: `Google Sheets: row appended${where ? ` (${where})` : ''}`, output: r?.updates }, { sheet_range: where });
      },
      gsheets_update_row: async (run: any, step: any, vars: Record<string, any>) => {
        const { id, tab } = sheetOf(step, vars);
        const keyCol = colIndex(String(step.key_column || 'A'));
        const keyValue = requireText(text(step.key_value, vars), 'Search value').trim();
        const cells = rowsOf<{ column: string; value: string }>(step.cells, ['column'], 50).map((c) => ({ idx: colIndex(c.column), value: cell(text(c.value, vars)) }));
        if (!cells.length) throw new Error("No cells given");
        const L = colLetters(keyCol);
        const found = await sheetsCall(run, 'GET', `${SHEETS}/${id}/values/${encodeURIComponent(a1(tab, `${L}1:${L}5000`))}?majorDimension=COLUMNS`);
        const colVals: string[] = found?.values?.[0] ?? [];
        const at = colVals.findIndex((v) => String(v ?? '').trim().toLowerCase() === keyValue.toLowerCase());
        if (at < 0) {
          if (!step.append_if_missing) return { result: `Google Sheets: no row found with ${keyValue.slice(0, 40)} in column ${L}`, vars: { sheet_row: 0 } };
          const width = Math.max(keyCol, ...cells.map((c) => c.idx)) + 1;
          const row = Array.from({ length: width }, () => '');
          row[keyCol] = cell(keyValue);
          for (const c of cells) row[c.idx] = c.value;
          const r = await sheetsCall(run, 'POST', `${SHEETS}/${id}/values/${encodeURIComponent(a1(tab, 'A1'))}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { majorDimension: 'ROWS', values: [row] });
          return setVars({ result: `Google Sheets: appended a new row (${keyValue.slice(0, 40)})`, output: r?.updates }, { sheet_row: 0, sheet_range: String(r?.updates?.updatedRange ?? '') });
        }
        const row = at + 1;
        await sheetsCall(run, 'POST', `${SHEETS}/${id}/values:batchUpdate`, { valueInputOption: 'RAW', data: cells.map((c) => ({ range: a1(tab, `${colLetters(c.idx)}${row}`), values: [[c.value]] })) });
        return setVars({ result: `Google Sheets: updated row ${row} (${cells.length} cells)`, output: { row, cells: cells.length } }, { sheet_row: row });
      },
    };

    // ---- Google Calendar event (through a connected Google calendar) ------------------------------
    /** Google calendar connections of the sub-account's team members (they belong to people, not to the sub-account). */
    const calendarConnections = (locationId: string) => {
      const users = teamOf(app, locationId);
      if (!users.length) return [];
      return app.db.all<any>(`SELECT id, account_email, account_name, status FROM oauth_connections WHERE provider = 'google' AND purpose = 'calendar' AND status = 'ok' AND user_id IN (${users.map(() => '?').join(',')}) ORDER BY created_at`, ...users.map((u) => u.id));
    };
    app.router.get('/api/connector-apps/google-calendars', 'location', (ctx) => calendarConnections(ctx.locationId).map((c) => ({ id: c.id, account_email: c.account_email, status: c.status })));
    meta(appMeta("Google Calendar", { type: 'gcal_create_event', label: "Google Calendar: create event", summary: 'Create an event in a connected Google Calendar or through Nango.', doc: 'Uses a connected Google Calendar under Settings → My account → Google or Outlook calendar. If there is only one, it is selected automatically. Calendar ID “primary” means the main calendar. Choose a time in a number of hours or days, or enter a date and duration in minutes. Retries with the same data do not create duplicate events. Google emails an invitation when an attendee is added. Provides {{var.gcal_event_url}}.', icon: 'calendars', needs: 'Settings → My account → Google or Outlook calendar (Google), or a Nango integration', keywords: 'google calendar event meeting', fields: [{ key: 'connection_id', label: "Connection", type: 'text', help: 'Leave blank to use the only connected Google account' }, { key: 'nango_integration', label: 'Or Nango integration', type: 'text', placeholder: 'google-calendar' }, { key: 'calendar_id', label: 'Calendar ID', type: 'text', default: 'primary' }, { key: 'title', label: "Title", type: 'text', default: 'Meeting with {{contact.name}}', required: true }, { key: 'description', label: "Description", type: 'textarea' }, { key: 'location', label: 'Location / link', type: 'text' }, ...WHEN_FIELDS, { key: 'attendee', label: 'Attendee (email, optional)', type: 'text', placeholder: '{{contact.email}}' }], provides: ['var.gcal_event_url', 'var.gcal_event_id'], sample: { title: 'Meeting with {{contact.name}}', when: 'in', amount: 2, unit: 'days', time: '10:00', duration: 45 } }));
    const gcalCreate = async (run: any, step: any, vars: Record<string, any>) => {
      const { start, end } = whenOf(app, run.location_id, step, vars);
      const calId = text(step.calendar_id, vars).trim() || 'primary';
      const attendee = text(step.attendee, vars).trim();
      // The id makes a retry create the same event, not a second one (Google ids: a–v and 0–9).
      const eventId = `pghl${sha256(`${run.id}:${step.id}:${calId}`).slice(0, 28)}`;
      const body: Record<string, unknown> = { id: eventId, summary: text(step.title, vars).slice(0, 500), description: text(step.description, vars).slice(0, 8000), location: text(step.location, vars).slice(0, 500) || undefined, start: { dateTime: start.toISOString() }, end: { dateTime: end.toISOString() }, ...(attendee && /^[^\s@]+@[^\s@]+$/.test(attendee) ? { attendees: [{ email: attendee }] } : {}) };
      const path = `/calendars/${encodeURIComponent(calId)}/events`;
      let data: any;
      if (step.nango_integration) {
        const r = await appCall(app, run.location_id, { nango_integration: String(step.nango_integration) }, { name: "Google Calendar", base: () => '', nangoPrefix: '/calendar/v3' }, { method: 'POST', path, query: { sendUpdates: body.attendees ? 'all' : 'none' }, body, accept: [409] });
        data = r.data;
      } else {
        const conns = calendarConnections(run.location_id);
        const wanted = text(step.connection_id, vars).trim();
        const conn = wanted ? conns.find((c) => c.id === wanted) : conns.length === 1 ? conns[0] : undefined;
        if (!conn) throw new Error(conns.length > 1 ? "Several Google connections; please choose one" : "No Google calendar connected (Settings → My account → Google or Outlook calendar), or give a Nango integration");
        const tok = await app.services.oauth?.token(conn.id);
        if (!tok) throw new Error("Google access not available; reconnect");
        const r = await connectorFetch(app)(`https://www.googleapis.com/calendar/v3${path}${qs({ sendUpdates: body.attendees ? 'all' : 'none' })}`, { method: 'POST', headers: { authorization: `Bearer ${tok}`, 'content-type': 'application/json' }, body: JSON.stringify(body), timeoutMs: 20_000, maxBytes: 1024 * 1024 });
        const raw = await r.text();
        data = raw ? JSON.parse(raw) : {};
        if (r.status === 409) data = { id: eventId, htmlLink: '' };
        else if (!r.ok) await readJson({ status: r.status, ok: false, headers: r.headers, text: async () => raw }, "Google Calendar");
      }
      return setVars({ result: `Google Calendar: created “${String(body.summary).slice(0, 40)}” at ${start.toISOString()}`, output: { id: data?.id ?? eventId, url: data?.htmlLink } }, { gcal_event_id: data?.id ?? eventId, gcal_event_url: data?.htmlLink ?? '' });
    };

    // These steps use connections that exist elsewhere, so there is no form of their own; they only need their handlers.
    app.services.workflowActions = { ...(app.services.workflowActions ?? {}), notion_create_item: notionCreate, ...sheetsActions, gcal_create_event: gcalCreate };
    registerActionMeta(app, metas);
  },
};

/** Airtable `fields` from the step's rows (empty names dropped, values rendered). */
function airtableFields(rows: unknown, vars: Record<string, any>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of rowsOf<{ field: string; value: string }>(rows, ['field'], 100)) out[String(r.field).trim()] = text(r.value, vars);
  if (!Object.keys(out).length) throw new Error("No fields given");
  return out;
}
