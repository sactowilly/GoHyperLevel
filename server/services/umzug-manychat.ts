import { createHash } from 'node:crypto';
import type { Account, Batch, CountRow, PartKey, RReference, RTagRec, SourceDef, SourceField, StepDef } from './umzug-core.js';
import { UmzugError, VendorHttp } from './umzug-http.js';
import { cell, type Json } from './umzug-flow.js';
import { counter } from './umzug-lib.js';

/**
 * ManyChat (Page API, https://api.manychat.com, header `Authorization: Bearer <page id>:<token>`). The API cannot list subscribers –
 * only look one up by id, name or field – so the contacts come from the export file (the generic reader, with the opt-in columns of
 * the export written into the consent ledger). The API gives what the file does not: the account's tags (created, so they exist
 * before the contacts arrive), and – as a reference list in the wiki – flows, tags, custom fields and bot field names, which
 * is what you need to rebuild the automations. Bot field values are never read into the list (they often hold secrets).
 */

const BASE = 'https://api.manychat.com';

const http = (creds: Record<string, string>, _meta: Record<string, string>, deps: { fetch?: any; sleep?: any; pauseMs?: number }) =>
  new VendorHttp({
    vendor: 'ManyChat',
    base: BASE,
    headers: () => ({ authorization: `Bearer ${creds.api_token ?? ''}` }),
    fetch: deps.fetch,
    sleep: deps.sleep,
    pauseMs: deps.pauseMs ?? 120,
    errorText: (b) => (typeof b?.message === 'string' ? b.message : typeof b?.details?.messages?.[0]?.message === 'string' ? b.details.messages[0].message : undefined),
  });

/** ManyChat wraps every answer in `{ status, data }`; a body with status "error" is an error even with HTTP 200. */
async function call(h: VendorHttp, path: string): Promise<any> {
  const j = await h.get(path);
  if (j?.status && j.status !== 'success') throw new UmzugError(400, `ManyChat: ${String(j.message ?? j.status).slice(0, 200)}`, path);
  return j?.data;
}
const list = (d: any): Json[] => (Array.isArray(d) ? d : []);

async function describe(h: VendorHttp, parts: PartKey[]) {
  const counts: CountRow[] = [];
  const fields: SourceField[] = [];
  const count = counter(counts);
  if (parts.includes('contacts')) {
    await count('contacts', 'tags', 'Tags', async () => list(await call(h, '/fb/page/getTags')).length);
    counts.push({ part: 'contacts', key: 'subscribers', label: "Contacts", total: null, error: "The ManyChat interface does not provide a contact list; the contacts come via the export file (“Upload export file” tab)" });
  }
  if (parts.includes('reference')) {
    await count('reference', 'flows', 'Flows', async () => list((await call(h, '/fb/page/getFlows'))?.flows).length);
    await count('reference', 'fields', "Custom fields", async () => list(await call(h, '/fb/page/getCustomFields')).length);
  }
  return { counts, fields, warnings: ['ManyChat cannot list contacts through its API (it can only look them up individually). Export them from ManyChat and upload the file in the “Upload export file” tab to include tags, fields, and consent from the opt-in columns.'] };
}

const TYPE: Record<string, string> = { text: 'Text', number: "Number", date: "Date", datetime: 'Date and time', boolean: "Yes/No", array: "List" };

const steps = (): StepDef[] => [
  {
    id: 'tags',
    label: 'Tags',
    part: 'contacts',
    async *run(ctx): AsyncGenerator<Batch> {
      const tags = list(await call(ctx.http, '/fb/page/getTags'));
      yield { records: tags.filter((t) => t.name).map((t): RTagRec => ({ kind: 'tag', name: String(t.name) })), cursor: undefined };
    },
  },
  {
    id: 'reference',
    label: 'Flows, tags, and fields → reference list',
    part: 'reference',
    async *run(ctx): AsyncGenerator<Batch> {
      const flowsData: Json = (await call(ctx.http, '/fb/page/getFlows')) ?? {};
      const flows = list(flowsData.flows);
      const folders = new Map(list(flowsData.folders).map((f) => [String(f.id), String(f.name ?? f.id)]));
      const tags = list(await call(ctx.http, '/fb/page/getTags'));
      const fields = list(await call(ctx.http, '/fb/page/getCustomFields'));
      const bot = list(await call(ctx.http, '/fb/page/getBotFields').catch(() => []));
      const body = [
        '# ManyChat account: flows, tags, and fields',
        '',
        `As of ${new Date().toISOString().slice(0, 10)}. This list is a **rebuilding reference**: ManyChat’s API provides flow names, not their content (messages, conditions, buttons). Recreate the flows you need in HyperLevel as workflows or chat flows, and check that nothing is missing before closing your ManyChat account.`,
        '',
        `## Flows (${flows.length})`,
        '',
        ...(flows.length ? ['| Flow | Folder | ID |', '| --- | --- | --- |', ...flows.map((f) => `| ${cell(f.name) || '–'} | ${cell(folders.get(String(f.folder_id))) || '–'} | ${cell(f.ns) || '–'} |`)] : ['_No flows._']),
        '',
        `## Tags (${tags.length})`,
        '',
        tags.length ? tags.map((t) => `- ${cell(t.name)}`).join('\n') : '_Keine Tags._',
        '',
        `## Eigene Felder (${fields.length})`,
        '',
        ...(fields.length ? ['| Field | Type | Description |', '| --- | --- | --- |', ...fields.map((f) => `| ${cell(f.name)} | ${cell(TYPE[String(f.type)] ?? f.type) || '–'} | ${cell(f.description) || '–'} |`)] : ['_No custom fields._']),
        '',
        `## Bot-Felder (${bot.length})`,
        '',
        bot.length ? `Names only — values are excluded from this list because they often contain secrets or credentials:\n\n${bot.map((f) => `- ${cell(f.name)} (${cell(TYPE[String(f.type)] ?? f.type) || '–'})`).join('\n')}` : '_No bot fields._',
      ].join('\n');
      if (flows.length) ctx.warn(`Flows: ${flows.length} ${flows.length === 1 ? 'flow' : 'flows'} were saved as a reference list in the Wiki (Migration section). ManyChat does not provide their content, so you will need to recreate them.`);
      yield { records: [{ kind: 'reference', ext: 'account', title: 'ManyChat account: flows, tags, and fields', body } satisfies RReference], cursor: undefined };
    },
  },
];

export const MANYCHAT: SourceDef = {
  key: 'manychat',
  label: 'ManyChat',
  tagline: 'Contacts from an export file with channels, tags, and fields, plus tags and a flow list from the API',
  credentials: [{ key: 'api_token', label: 'API token', secret: true, placeholder: '123456789:abcdef…', hint: 'ManyChat → Settings → “API” → “Generate Your API Key” (Pro plan)' }],
  howto: [
    'In ManyChat, open Settings → API → Generate Your API Key (the API is available on the Pro plan). Paste the key here; it starts with the page ID, a colon, and the token.',
    'The API cannot list contacts. Export them from ManyChat (Contacts → Export or the bulk menu), then upload the file in the “Upload export file” tab. It includes names, email, phone, tags, custom fields, and opt-in columns.',
    'HyperLevel uses the key to create tags and save a flow reference list in the Wiki. The import is read-only; nothing changes in ManyChat.',
  ],
  limits: [
    'Contacts through the API (ManyChat does not provide a list; use the export file)',
    'Flow content (messages, conditions, buttons); only names and folders appear in the Wiki reference list',
    'Conversation history, live chat messages, and broadcast statistics',
    'Channel connections (Instagram, WhatsApp, Messenger, Telegram) and templates; set these up again in HyperLevel. Contact channel IDs (such as Instagram IDs) only work in ManyChat.',
    'Bot field values (excluded from the list because they may contain sensitive data)',
  ],
  parts: [
    { key: 'contacts', label: 'Create account tags', on: true, note: 'Contacts are imported from the export file.' },
    { key: 'reference', label: 'Flows, tags, and fields → Wiki reference list', on: true, note: 'Names, folders, and types to help you rebuild them.' },
  ],
  exports: [
    { key: 'contacts', label: 'Contact export (CSV)', accept: ['.csv'], describe: 'ManyChat → Contacts → Export (CSV). The “Opt-in Email” and “Opt-in Phone” columns are recorded as consent proof; “Subscribed” = no is marked as do not disturb.', part: 'contacts' },
  ],
  http,
  async connect(creds, deps): Promise<Account> {
    const h = http(creds, {}, deps);
    const d = (await call(h, '/fb/page/getInfo')) ?? {};
    const id = String(d.id ?? '');
    return { account: /^\d{3,25}$/.test(id) ? `page-${id}` : `key-${createHash('sha256').update(String(creds.api_token ?? '')).digest('hex').slice(0, 10)}`, label: String(d.name ?? 'ManyChat page').slice(0, 120), meta: {} };
  },
  describe: (h, parts) => describe(h, parts),
  steps: (parts) => steps().filter((s) => parts.includes(s.part)),
};
