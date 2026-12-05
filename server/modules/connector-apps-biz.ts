import { createHash } from 'node:crypto';
import type { App, Module } from '../core/app.js';
import { normalizePhone, sha256 } from '../core/util.js';
import { appCall, appMeta, basic, MAP_FIELD, NANGO_FIELD, saveResult, setVars, usesNango, whenOf, WHEN_FIELDS, type AppSpec } from '../services/app-kit.js';
import { connectorFetch, readJson, registerConnector, type ConnectorConfig } from '../services/connectors.js';
import { parseNumber } from '../services/formatters.js';
import { stripeRequest, StripeError } from '../services/stripe.js';
import { registerActionMeta, requireText, rowsOf, text, tzOf, type ActionMeta, type FieldDef } from '../services/wfx-kit.js';

/**
 * Native app steps without Composio, part 2 – business tools: HubSpot (create/update contact), Mailchimp and Brevo (add to list),
 * Shopify (create discount code, get order), WooCommerce (get order), Stripe (create customer / payment link, with the
 * sub-account's own Stripe key), Calendly (cancel meeting), Typeform (fetch a response) and Zoom (create meeting).
 * Credentials: Apps → Direct connections (API key/token) or a Nango integration for OAuth. Docs: docs/workflow-actions.md#apps.
 */

const needToken = (cfg: ConnectorConfig, what: string) => {
  if (!usesNango(cfg) && !cfg.token) throw new Error(`${what}: token is missing (Apps → Direct connections)`);
};
const bearer = (c: ConnectorConfig): Record<string, string> => (c.token ? { authorization: `Bearer ${c.token}` } : {});
const stableId = (run: any, step: any, extra = '') => sha256(`${run.id}:${step.id ?? ''}:${extra}`).slice(0, 32);
const short = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);

// --- pure helpers (tested) ---------------------------------------------------------------------------

/** Mailchimp's member id: MD5 of the lower-case address. */
export const mailchimpHash = (email: string) => createHash('md5').update(email.trim().toLowerCase()).digest('hex');

/** The data center of a Mailchimp key ("…-us21" → "us21"), checked so it can never name another host. */
export function mailchimpDc(key: string): string {
  const dc = String(key ?? '').split('-')[1] ?? '';
  if (!/^[a-z]{2,4}\d{1,2}$/.test(dc)) throw new Error('Mailchimp: the API key must end with a data center such as -us21');
  return dc;
}

/** The Calendly event id from a URI (…/scheduled_events/UUID[/invitees/…]) or a bare id. */
export function calendlyEventId(input: string): string | null {
  const s = String(input ?? '').trim();
  const m = s.match(/scheduled_events\/([0-9a-f-]{36})/i) ?? s.match(/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
  return m ? m[1].toLowerCase() : null;
}

/** One Typeform answer as readable text. */
export function typeformAnswer(a: any): string {
  switch (a?.type) {
    case 'text': return String(a.text ?? '');
    case 'email': return String(a.email ?? '');
    case 'phone_number': return String(a.phone_number ?? '');
    case 'url': return String(a.url ?? '');
    case 'file_url': return String(a.file_url ?? '');
    case 'date': return String(a.date ?? '');
    case 'number': return String(a.number ?? '');
    case 'boolean': return a.boolean ? 'Yes' : 'No';
    case 'choice': return String(a.choice?.label ?? a.choice?.other ?? '');
    case 'choices': return [...(a.choices?.labels ?? []), ...(a.choices?.other ? [a.choices.other] : [])].join(', ');
    case 'payment': return [a.payment?.amount, a.payment?.success === false ? '(failed)' : ''].filter(Boolean).join(' ');
    default: return '';
  }
}

/** Typeform answers by the field's reference and as "Frage: Antwort" lines (titles from the form definition when known). */
export function typeformAnswers(response: any, titles: Record<string, string> = {}): { byRef: Record<string, string>; lines: string } {
  const byRef: Record<string, string> = {};
  const lines: string[] = [];
  for (const a of Array.isArray(response?.answers) ? response.answers.slice(0, 200) : []) {
    const key = String(a?.field?.ref ?? a?.field?.id ?? '');
    if (!key) continue;
    const v = typeformAnswer(a).slice(0, 5000);
    byRef[key] = v;
    lines.push(`${titles[String(a.field?.id)] ?? key}: ${v}`);
  }
  return { byRef, lines: lines.join('\n') };
}

/** A discount code that is the same for a repeated run of the same step (so a retry does not create a second one). */
export const autoDiscountCode = (seed: string) => `GH${sha256(seed).slice(0, 8).toUpperCase()}`;

/** The decimal text Shopify expects for money ("12.50"). */
export const decimal = (n: number) => n.toFixed(2);

/** Shopify order lookup: a GraphQL id for ids and long numbers, else a search on the order name (#1001). */
export function shopifyOrderRef(input: string): { id?: string; query?: string } {
  const s = String(input ?? '').trim();
  if (!s) throw new Error('Order is required (number such as #1001 or ID)');
  const gid = s.match(/^gid:\/\/shopify\/Order\/(\d{3,20})$/);
  if (gid) return { id: s };
  if (/^\d{10,20}$/.test(s)) return { id: `gid://shopify/Order/${s}` };
  const name = s.match(/^#?([\w-]{1,40})$/);
  if (!name) throw new Error('Invalid order number (for example, #1001)');
  return { query: `name:#${name[1]}` };
}

// --- specs ---------------------------------------------------------------------------------------------

const hubspotSpec: AppSpec = { name: 'HubSpot', base: () => 'https://api.hubapi.com', headers: bearer };
const mailchimpSpec: AppSpec = { name: 'Mailchimp', base: (c) => `https://${mailchimpDc(c.api_key)}.api.mailchimp.com/3.0`, headers: (c): Record<string, string> => (c.api_key ? { authorization: basic('gohigh', c.api_key) } : {}), nangoPrefix: '/3.0' };
const brevoSpec: AppSpec = { name: 'Brevo', base: () => 'https://api.brevo.com/v3', headers: (c): Record<string, string> => (c.api_key ? { 'api-key': c.api_key } : {}) };
const SHOPIFY_VERSION = '2026-04';
const shopifySpec = (c: ConnectorConfig): AppSpec => ({ name: 'Shopify', base: (x) => `https://${x.shop}/admin/api/${x.api_version || SHOPIFY_VERSION}`, headers: (x): Record<string, string> => (x.token ? { 'x-shopify-access-token': x.token } : {}), nangoPrefix: `/admin/api/${c.api_version || SHOPIFY_VERSION}` });
const wooSpec: AppSpec = { name: 'WooCommerce', base: (c) => `${c.store_url.replace(/\/+$/, '')}/wp-json/wc/v3`, headers: (c): Record<string, string> => (c.consumer_key && c.consumer_secret ? { authorization: basic(c.consumer_key, c.consumer_secret) } : {}) };
const calendlySpec: AppSpec = { name: 'Calendly', base: () => 'https://api.calendly.com', headers: bearer };
const typeformSpec: AppSpec = { name: 'Typeform', base: (c) => c.base_url || 'https://api.typeform.com', headers: bearer };
const zoomSpec: AppSpec = { name: 'Zoom', base: () => 'https://api.zoom.us/v2', nangoPrefix: '/v2' };

// --- Zoom server-to-server token (cached for its lifetime) ----------------------------------------------

const zoomTokens = new Map<string, { token: string; exp: number }>();
async function zoomToken(app: App, locationId: string, cfg: ConnectorConfig): Promise<string> {
  const key = `${locationId}:${cfg.account_id}:${cfg.client_id}`;
  const hit = zoomTokens.get(key);
  if (hit && hit.exp - Date.now() > 60_000) return hit.token;
  const r = await connectorFetch(app)(`https://zoom.us/oauth/token?${new URLSearchParams({ grant_type: 'account_credentials', account_id: cfg.account_id })}`, {
    method: 'POST',
    headers: { authorization: basic(cfg.client_id, cfg.client_secret), 'content-type': 'application/x-www-form-urlencoded' },
    body: '',
    timeoutMs: 15_000,
    maxBytes: 64 * 1024,
  });
  const data = await readJson(r, 'Zoom');
  if (!data?.access_token) throw new Error('Zoom: no credentials received — check the account ID, client ID, and secret');
  zoomTokens.set(key, { token: String(data.access_token), exp: Date.now() + (Number(data.expires_in) || 3600) * 1000 });
  return String(data.access_token);
}

// --- field sets ------------------------------------------------------------------------------------------

const propertyRows = (label: string, ph: string): FieldDef => ({ key: 'rows', label, type: 'rows', addLabel: '+ Eigenschaft', rows: [{ key: 'property', label: 'Interner Name', type: 'text', placeholder: ph }, { key: 'value', label: 'Wert', type: 'text' }] });
const PERSON_FIELDS = (prefix = ''): FieldDef[] => [
  { key: 'first_name', label: 'Vorname', type: 'text', default: '{{contact.first_name}}' },
  { key: 'last_name', label: 'Nachname', type: 'text', default: '{{contact.last_name}}' },
  { key: 'phone', label: 'Telefon', type: 'text', default: '{{contact.phone}}', help: prefix },
];

export const connectorAppsBizModule: Module = {
  name: 'connector-apps-biz',
  register(app) {
    const metas: ActionMeta[] = [];
    const meta = (m: ReturnType<typeof appMeta>) => void metas.push(m);
    const loc = (run: any) => run.location_id as string;

    // ---- HubSpot -----------------------------------------------------------------------------------
    const hubspotProps = (step: any, vars: Record<string, any>, withEmail: boolean): Record<string, string> => {
      const p: Record<string, string> = {};
      const set = (k: string, v: string) => {
        const t = v.trim();
        if (t !== '') p[k] = t.slice(0, 5000);
      };
      if (withEmail) set('email', text(step.email, vars));
      set('firstname', text(step.first_name, vars));
      set('lastname', text(step.last_name, vars));
      set('phone', text(step.phone, vars));
      set('company', text(step.company, vars));
      for (const r of rowsOf<{ property: string; value: string }>(step.rows, ['property'], 50)) {
        const k = String(r.property).trim();
        if (!/^[a-z][a-z0-9_]{0,99}$/.test(k)) throw new Error(`HubSpot property “${k.slice(0, 40)}” is invalid (use the lowercase internal name, for example lifecyclestage)`);
        set(k, text(r.value, vars));
      }
      return p;
    };
    const hubspotOut = (r: { data: any }, created: boolean, text0: string) => setVars({ result: text0, output: { id: r.data?.id, created } }, { hubspot_contact_id: r.data?.id, hubspot_created: created });
    registerConnector(app, {
      key: 'hubspot',
      name: 'HubSpot',
      category: 'CRM & sales',
      icon: 'contacts',
      description: 'Create or update HubSpot contacts directly, without a relay service.',
      credentials: 'Add a private HubSpot app token under Apps → Direct connections. The app needs the crm.objects.contacts.write permission. You can also connect through Nango.',
      guide: ['In HubSpot, open Settings → Integrations → Private Apps, create an app, and add the crm.objects.contacts.read and crm.objects.contacts.write scopes.', 'Paste the access token (pat-…) here and select “Test connection”.', 'In a workflow, choose “HubSpot: create contact” or “HubSpot: update contact”.'],
      fields: [{ key: 'token', label: 'Access token', secret: true, max: 300, pattern: /^pat-[a-z0-9]+-[\w-]{20,200}$/i, patternHint: 'Private app tokens start with pat-', placeholder: 'pat-eu1-…' }, NANGO_FIELD],
      steps: ['HubSpot: create contact', 'HubSpot: update contact'],
      test: async (a, cfg) => {
        needToken(cfg, 'HubSpot');
        await appCall(a, '', cfg, hubspotSpec, { path: '/crm/v3/objects/contacts', query: { limit: 1 } });
        return 'Connected — contacts are readable';
      },
      actions: {
        hubspot_create_contact: async (a, cfg, run, step, vars) => {
          needToken(cfg, 'HubSpot');
          const props = hubspotProps(step, vars, true);
          if (!props.email) throw new Error('Email is required');
          const r = await appCall(a, loc(run), cfg, hubspotSpec, { method: 'POST', path: '/crm/v3/objects/contacts', body: { properties: props }, accept: [409] });
          if (r.status !== 409) return saveResult(hubspotOut(r, true, `HubSpot: created contact ${r.data?.id ?? ''}`), step, r.data?.id);
          const id = String(r.data?.message ?? '').match(/Existing ID:\s*(\d+)/i)?.[1];
          if (!id) throw new Error('HubSpot: contact already exists, but HubSpot did not provide its ID');
          if (step.update_existing === false) return saveResult(setVars({ result: `HubSpot: contact ${id} already exists (unchanged)` }, { hubspot_contact_id: id, hubspot_created: false }), step, id);
          const u = await appCall(a, loc(run), cfg, hubspotSpec, { method: 'PATCH', path: `/crm/v3/objects/contacts/${id}`, body: { properties: props } });
          return saveResult(hubspotOut({ data: { id, ...u.data } }, false, `HubSpot: updated existing contact ${id}`), step, id);
        },
        hubspot_update_contact: async (a, cfg, run, step, vars) => {
          needToken(cfg, 'HubSpot');
          const id = text(step.contact_id, vars).trim();
          const email = text(step.email, vars).trim();
          if (!id && !email) throw new Error('Enter a HubSpot ID or email address to search');
          if (id && !/^\d{1,20}$/.test(id)) throw new Error('HubSpot ID is invalid (digits only)');
          const props = hubspotProps(step, vars, false);
          if (!Object.keys(props).length) throw new Error('No properties to update were provided');
          const r = await appCall(a, loc(run), cfg, hubspotSpec, { method: 'PATCH', path: `/crm/v3/objects/contacts/${id || encodeURIComponent(email)}`, query: id ? {} : { idProperty: 'email' }, body: { properties: props }, accept: [404] });
          if (r.status === 404) {
            if (!step.create_if_missing || !email) return { result: `HubSpot: no contact found (${id || email})`, vars: { hubspot_found: false } };
            const c = await appCall(a, loc(run), cfg, hubspotSpec, { method: 'POST', path: '/crm/v3/objects/contacts', body: { properties: { ...props, email } } });
            return saveResult(setVars(hubspotOut(c, true, `HubSpot: created contact ${c.data?.id ?? ''}`), { hubspot_found: false }), step, c.data?.id);
          }
          return saveResult(setVars(hubspotOut(r, false, `HubSpot: updated contact ${r.data?.id ?? id}`), { hubspot_found: true }), step, r.data?.id);
        },
      },
    });
    const HUBSPOT_PERSON: FieldDef[] = [...PERSON_FIELDS(), { key: 'company', label: 'Company', type: 'text', default: '{{contact.company}}' }, propertyRows('Additional properties', 'lifecyclestage')];
    meta(appMeta('HubSpot', { type: 'hubspot_create_contact', label: 'HubSpot: create contact', summary: 'Create a HubSpot contact, updating an existing contact with the same email address.', doc: 'Email is required. Empty fields are not sent. Add properties by their internal name (HubSpot → Settings → Properties), for example lifecyclestage = lead. Existing contacts are updated by default; turn off the option to leave them unchanged. Provides {{var.hubspot_contact_id}}.', icon: 'contacts', needs: 'Apps → Direct connections → HubSpot', keywords: 'hubspot crm contact create', fields: [{ key: 'email', label: 'Email', type: 'text', default: '{{contact.email}}', required: true }, ...HUBSPOT_PERSON, { key: 'update_existing', label: 'Update existing contact', type: 'bool', default: true }, MAP_FIELD], provides: ['var.hubspot_contact_id', 'var.hubspot_created'], sample: { email: '{{contact.email}}', first_name: '{{contact.first_name}}', rows: [{ property: 'lifecyclestage', value: 'lead' }] } }));
    meta(appMeta('HubSpot', { type: 'hubspot_update_contact', label: 'HubSpot: update contact', summary: 'Update HubSpot contact properties, finding the contact by ID or email address.', doc: 'Enter either the HubSpot ID or an email address to search. Only non-empty properties are updated. “Create if not found” performs an upsert and requires an email address. {{var.hubspot_found}} indicates whether the contact already existed.', icon: 'contacts', needs: 'Apps → Direct connections → HubSpot', keywords: 'hubspot crm contact update upsert', fields: [{ key: 'contact_id', label: 'HubSpot ID', type: 'text', placeholder: '{{var.hubspot_contact_id}}' }, { key: 'email', label: 'Or email to search', type: 'text', default: '{{contact.email}}' }, ...HUBSPOT_PERSON, { key: 'create_if_missing', label: 'Create if not found', type: 'bool' }, MAP_FIELD], provides: ['var.hubspot_contact_id', 'var.hubspot_found'], sample: { email: '{{contact.email}}', rows: [{ property: 'lifecyclestage', value: 'customer' }], create_if_missing: true } }));

    // ---- Mailchimp -----------------------------------------------------------------------------------
    registerConnector(app, {
      key: 'mailchimp',
      name: 'Mailchimp',
      category: 'Marketing',
      icon: 'email',
      description: 'Add contacts to a Mailchimp audience or update them, including their tags.',
      credentials: 'Add a Mailchimp API key under Apps → Direct connections. It ends with a data center such as -us21. A default audience is optional. You can also connect through Nango.',
      guide: ['In Mailchimp, open Profile → Extras → API keys and select “Create A Key”.', 'Find the audience ID under Audience → Settings → Audience name and defaults.', 'In a workflow, choose “Mailchimp: add to audience”. Only add contacts who have given consent.'],
      fields: [{ key: 'api_key', label: 'API key', secret: true, max: 100, pattern: /^[a-f0-9]{32}-[a-z]{2,4}\d{1,2}$/, patternHint: 'The key has 32 characters followed by a data center, such as -us21', placeholder: '…-us21' }, { key: 'default_list_id', label: 'Default audience (ID)', max: 20, pattern: /^[a-f0-9]{6,20}$/i, patternHint: 'Audience IDs contain letters a–f and digits' }, NANGO_FIELD],
      steps: ['Mailchimp: add to audience'],
      test: async (a, cfg) => {
        if (!usesNango(cfg) && !cfg.api_key) throw new Error('Mailchimp: API key is missing');
        const r = await appCall(a, '', cfg, mailchimpSpec, { path: '/ping' });
        return String(r.data?.health_status ?? 'Connected').slice(0, 80);
      },
      actions: {
        mailchimp_add_member: async (a, cfg, run, step, vars) => {
          if (!usesNango(cfg) && !cfg.api_key) throw new Error('Mailchimp: API key is missing (Apps → Direct connections)');
          const list = text(step.list_id, vars).trim() || cfg.default_list_id;
          if (!list || !/^[a-zA-Z0-9]{4,30}$/.test(list)) throw new Error('Audience ID is missing or invalid (in the step or connection defaults)');
          const email = requireText(text(step.email, vars), 'Email').toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Email address is invalid');
          const status = ['subscribed', 'pending', 'unsubscribed'].includes(step.status) ? step.status : 'subscribed';
          const merge: Record<string, string> = {};
          const m = (k: string, v: string) => {
            if (v.trim()) merge[k] = v.trim().slice(0, 255);
          };
          m('FNAME', text(step.first_name, vars));
          m('LNAME', text(step.last_name, vars));
          const phone = normalizePhone(text(step.phone, vars));
          if (phone) m('PHONE', phone);
          for (const r of rowsOf<{ tag: string; value: string }>(step.rows, ['tag'], 30)) {
            const k = String(r.tag).trim().toUpperCase();
            if (!/^[A-Z][A-Z0-9_]{0,9}$/.test(k)) throw new Error(`Merge tag “${k.slice(0, 20)}” is invalid (up to 10 characters, for example COMPANY)`);
            m(k, text(r.value, vars));
          }
          const hash = mailchimpHash(email);
          // PUT is create-or-update; status_if_new keeps an existing member's status (someone who unsubscribed stays unsubscribed)
          const r = await appCall(a, loc(run), cfg, mailchimpSpec, { method: 'PUT', path: `/lists/${list}/members/${hash}`, body: { email_address: email, status_if_new: status, ...(Object.keys(merge).length ? { merge_fields: merge } : {}) } });
          const tags = text(step.tags, vars).split(',').map((t) => t.trim()).filter(Boolean).slice(0, 20);
          if (tags.length) await appCall(a, loc(run), cfg, mailchimpSpec, { method: 'POST', path: `/lists/${list}/members/${hash}/tags`, body: { tags: tags.map((name) => ({ name: name.slice(0, 100), status: 'active' })) } });
          return saveResult(setVars({ result: `Mailchimp: ${email} (${r.data?.status ?? status})${tags.length ? `, ${tags.length} tag(s)` : ''}`, output: { id: r.data?.id, status: r.data?.status } }, { mailchimp_status: r.data?.status, mailchimp_member_id: r.data?.id }), step, r.data?.status);
        },
      },
    });
    meta(appMeta('Mailchimp', { type: 'mailchimp_add_member', label: 'Mailchimp: add to audience', summary: 'Add an email address to a Mailchimp audience or update it, with optional tags.', doc: 'Use this only for contacts who have given consent. Double opt-in makes Mailchimp send a confirmation email first. Members who have unsubscribed stay unsubscribed. Merge tags (FNAME, LNAME, PHONE, …) are filled from contact fields; add more in the rows below. Separate tags with commas. Provides {{var.mailchimp_status}}.', icon: 'email', needs: 'Apps → Direct connections → Mailchimp', keywords: 'mailchimp newsletter audience list tag subscriber', fields: [{ key: 'list_id', label: 'Audience (ID)', type: 'text' }, { key: 'email', label: 'Email', type: 'text', default: '{{contact.email}}', required: true }, ...PERSON_FIELDS(), { key: 'status', label: 'Status for new members', type: 'select', options: [['subscribed', 'Subscribed'], ['pending', 'Pending confirmation (double opt-in)'], ['unsubscribed', 'Unsubscribed']], default: 'subscribed' }, { key: 'tags', label: 'Tags (comma-separated)', type: 'text', placeholder: 'customer, newsletter' }, { key: 'rows', label: 'Additional merge tags', type: 'rows', addLabel: '+ Merge tag', rows: [{ key: 'tag', label: 'Tag', type: 'text', placeholder: 'COMPANY' }, { key: 'value', label: 'Value', type: 'text' }] }, MAP_FIELD], provides: ['var.mailchimp_status', 'var.mailchimp_member_id'], sample: { email: '{{contact.email}}', status: 'pending', tags: 'customer' } }));

    // ---- Brevo ---------------------------------------------------------------------------------------
    registerConnector(app, {
      key: 'brevo',
      name: 'Brevo',
      category: 'Marketing',
      icon: 'email',
      description: 'Create or update Brevo contacts and add them to lists.',
      credentials: 'Add a Brevo API key under Apps → Direct connections. You can optionally provide default list IDs.',
      guide: ['In Brevo, open Profile → SMTP & API → API keys and create a new key.', 'Find list IDs under Contacts → Lists.', 'In a workflow, choose “Brevo: add contact”. Only add contacts who have given consent.'],
      fields: [{ key: 'api_key', label: 'API key', secret: true, max: 200, pattern: /^[\w-]{30,200}$/, patternHint: 'The API key can contain letters, digits, and hyphens' }, { key: 'default_list_ids', label: 'Default list IDs (comma-separated)', max: 60, pattern: /^\d+(\s*,\s*\d+)*$/, patternHint: 'Enter list IDs separated by commas' }],
      steps: ['Brevo: add contact'],
      test: async (a, cfg) => {
        if (!cfg.api_key) throw new Error('Brevo: API key is missing');
        const r = await appCall(a, '', cfg, brevoSpec, { path: '/account' });
        return `Connected to ${String(r.data?.companyName || r.data?.email || 'Brevo')}`;
      },
      actions: {
        brevo_add_contact: async (a, cfg, run, step, vars) => {
          if (!cfg.api_key) throw new Error('Brevo: API key is missing (Apps → Direct connections)');
          const email = requireText(text(step.email, vars), 'Email').toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Email address is invalid');
          const attrs: Record<string, string> = {};
          const set = (k: string, v: string) => {
            if (v.trim()) attrs[k] = v.trim().slice(0, 255);
          };
          set('FIRSTNAME', text(step.first_name, vars));
          set('LASTNAME', text(step.last_name, vars));
          const phone = normalizePhone(text(step.phone, vars));
          if (phone) set('SMS', phone);
          for (const r of rowsOf<{ attribute: string; value: string }>(step.rows, ['attribute'], 30)) {
            const k = String(r.attribute).trim().toUpperCase();
            if (!/^[A-Z][A-Z0-9_]{0,59}$/.test(k)) throw new Error(`Brevo attribute “${k.slice(0, 30)}” is invalid (use uppercase letters, digits, and underscores)`);
            set(k, text(r.value, vars));
          }
          const ids = (text(step.list_ids, vars).trim() || cfg.default_list_ids || '').split(',').map((x) => x.trim()).filter((x) => /^\d+$/.test(x)).map(Number).slice(0, 20);
          const r = await appCall(a, loc(run), cfg, brevoSpec, { method: 'POST', path: '/contacts', body: { email, ...(Object.keys(attrs).length ? { attributes: attrs } : {}), ...(ids.length ? { listIds: ids } : {}), updateEnabled: step.update_existing !== false } });
          const id = r.data?.id;
          return saveResult(setVars({ result: `Brevo: ${email} ${r.status === 204 ? 'updated' : 'created'}${ids.length ? ` (list ${ids.join(', ')})` : ''}`, output: { id } }, { brevo_contact_id: id ?? '' }), step, id);
        },
      },
    });
    meta(appMeta('Brevo', { type: 'brevo_add_contact', label: 'Brevo: add contact', summary: 'Create or update a Brevo contact and add it to lists.', doc: 'Use this only for contacts who have given consent. Separate list IDs with commas; leave blank to use the connection defaults. Phone numbers are normalized to international format for the SMS attribute. Add other attributes by their uppercase name, such as COMPANY. Provides {{var.brevo_contact_id}}.', icon: 'email', needs: 'Apps → Direct connections → Brevo', keywords: 'brevo newsletter list contact', fields: [{ key: 'email', label: 'Email', type: 'text', default: '{{contact.email}}', required: true }, ...PERSON_FIELDS(), { key: 'list_ids', label: 'List IDs (comma-separated)', type: 'text', placeholder: '3, 7' }, { key: 'update_existing', label: 'Update existing contact', type: 'bool', default: true }, { key: 'rows', label: 'Additional attributes', type: 'rows', addLabel: '+ Attribute', rows: [{ key: 'attribute', label: 'Attribute', type: 'text', placeholder: 'COMPANY' }, { key: 'value', label: 'Value', type: 'text' }] }, MAP_FIELD], provides: ['var.brevo_contact_id'], sample: { email: '{{contact.email}}', list_ids: '3' } }));

    // ---- Shopify (Admin GraphQL) ---------------------------------------------------------------------
    const gql = async (a: App, locationId: string, cfg: ConnectorConfig, query: string, variables: Record<string, unknown>) => {
      if (!usesNango(cfg) && !cfg.token) throw new Error('Shopify: token is missing (Apps → Direct connections)');
      const r = await appCall(a, locationId, cfg, shopifySpec(cfg), { method: 'POST', path: '/graphql.json', body: { query, variables } });
      if (Array.isArray(r.data?.errors) && r.data.errors.length) throw new Error(`Shopify: ${String(r.data.errors[0]?.message ?? 'Error').slice(0, 200)}`);
      return r.data?.data ?? {};
    };
    registerConnector(app, {
      key: 'shopify',
      name: 'Shopify',
      category: 'E-Commerce',
      icon: 'cart',
      description: 'Create discount codes and retrieve orders through the Shopify Admin API.',
      credentials: 'Add your shop address (name.myshopify.com) and a custom app Admin API access token (shpat_…) under Apps → Direct connections. Grant write_discounts and read_orders, or connect through Nango.',
      guide: ['In Shopify Admin, open Settings → Apps and sales channels → Develop apps. Create an app, grant the write_discounts and read_orders Admin API scopes, and install it.', 'Paste the Admin API access token (shpat_…) and your name.myshopify.com address here.', 'Orders older than 60 days also require the read_all_orders permission.'],
      fields: [
        { key: 'shop', label: 'Shop address', required: true, max: 100, pattern: /^[a-z0-9][a-z0-9-]{0,60}\.myshopify\.com$/, patternHint: 'Enter name.myshopify.com (without https://)', placeholder: 'my-shop.myshopify.com' },
        { key: 'token', label: 'Admin API token', secret: true, max: 200, pattern: /^shp(at|ca|ua)_[a-f0-9]{20,100}$/i, patternHint: 'The token starts with shpat_', placeholder: 'shpat_…' },
        { key: 'api_version', label: 'API version', max: 10, pattern: /^\d{4}-(01|04|07|10)$/, patternHint: 'Use YYYY-MM with 01, 04, 07, or 10', placeholder: SHOPIFY_VERSION, help: `Leave blank for ${SHOPIFY_VERSION}.` },
        NANGO_FIELD,
      ],
      steps: ['Shopify: create discount code', 'Shopify: get order'],
      test: async (a, cfg) => {
        const d = await gql(a, '', cfg, '{ shop { name } }', {});
        return `Connected to ${String(d.shop?.name ?? 'Shopify')}`;
      },
      actions: {
        shopify_create_discount: async (a, cfg, run, step, vars) => {
          const manual = text(step.code, vars).trim().toUpperCase();
          if (manual && !/^[A-Z0-9][A-Z0-9_-]{2,40}$/.test(manual)) throw new Error('Discount code is invalid (3–41 characters: A–Z, 0–9, _ and -)');
          const code = manual || autoDiscountCode(`${run.id}:${step.id ?? ''}`);
          const kind = step.kind === 'fixed' ? 'fixed' : 'percent';
          const value = parseNumber(text(step.value, vars));
          if (!(value > 0)) throw new Error('Discount value must be greater than 0');
          if (kind === 'percent' && value > 100) throw new Error('Percentage discount cannot exceed 100');
          const days = Number(text(step.valid_days, vars));
          const minimum = parseNumber(text(step.minimum, vars));
          const limit = Number(text(step.usage_limit, vars));
          const input: Record<string, unknown> = {
            title: short(text(step.title, vars) || `HyperLevel ${code}`, 255),
            code,
            startsAt: new Date().toISOString(),
            ...(days > 0 ? { endsAt: new Date(Date.now() + Math.min(days, 3650) * 86_400_000).toISOString() } : {}),
            ...(limit > 0 ? { usageLimit: Math.floor(limit) } : {}),
            appliesOncePerCustomer: step.once_per_customer !== false,
            customerSelection: { all: true },
            customerGets: { value: kind === 'percent' ? { percentage: value / 100 } : { discountAmount: { amount: decimal(value), appliesOnEachItem: false } }, items: { all: true } },
            ...(minimum > 0 ? { minimumRequirement: { subtotal: { greaterThanOrEqualToSubtotal: decimal(minimum) } } } : {}),
          };
          const d = await gql(a, loc(run), cfg, 'mutation($d: DiscountCodeBasicInput!) { discountCodeBasicCreate(basicCodeDiscount: $d) { codeDiscountNode { id } userErrors { field message code } } }', { d: input });
          const res = d.discountCodeBasicCreate;
          const err = res?.userErrors?.[0];
          if (err) {
            // a retry of the same step: the generated code exists already
            if (!manual && String(err.code) === 'TAKEN') return saveResult(setVars({ result: `Shopify: discount code ${code} already exists (retry)`, output: { code } }, { discount_code: code }), step, code);
            throw new Error(`Shopify: ${short(err.message, 200)}`);
          }
          return saveResult(setVars({ result: `Shopify: created discount code ${code} (${kind === 'percent' ? `${value}%` : `${decimal(value)} fixed amount`})`, output: { code, id: res?.codeDiscountNode?.id } }, { discount_code: code, discount_id: res?.codeDiscountNode?.id ?? '' }), step, code);
        },
        shopify_get_order: async (a, cfg, run, step, vars) => {
          const ref = shopifyOrderRef(text(step.order, vars));
          const fields = 'id name email createdAt cancelledAt displayFinancialStatus displayFulfillmentStatus totalPriceSet { shopMoney { amount currencyCode } } lineItems(first: 20) { nodes { title quantity } }';
          const d = ref.id ? await gql(a, loc(run), cfg, `query($id: ID!) { order(id: $id) { ${fields} } }`, { id: ref.id }) : await gql(a, loc(run), cfg, `query($q: String!) { orders(first: 1, query: $q) { nodes { ${fields} } } }`, { q: ref.query });
          const o = ref.id ? d.order : d.orders?.nodes?.[0];
          if (!o) return { result: `Shopify: no order found (${short(text(step.order, vars), 40)})`, vars: { shopify_found: false } };
          const items = (o.lineItems?.nodes ?? []).map((l: any) => `${l.quantity}× ${l.title}`).join(', ');
          const money = o.totalPriceSet?.shopMoney ?? {};
          return saveResult(setVars({ result: `Shopify: order ${o.name} — ${o.displayFinancialStatus ?? ''}, ${o.displayFulfillmentStatus ?? ''}, ${money.amount ?? ''} ${money.currencyCode ?? ''}`.trim(), output: { id: o.id, name: o.name, status: o.displayFinancialStatus, total: money.amount } }, { shopify_found: true, shopify_order_id: o.id, shopify_order_name: o.name, shopify_order_status: String(o.displayFinancialStatus ?? '').toLowerCase(), shopify_fulfillment: String(o.displayFulfillmentStatus ?? '').toLowerCase(), shopify_order_total: money.amount ?? '', shopify_order_currency: money.currencyCode ?? '', shopify_order_email: o.email ?? '', shopify_order_items: items, shopify_order_cancelled: !!o.cancelledAt }), step, o.displayFinancialStatus);
        },
      },
    });
    meta(appMeta('Shopify', { type: 'shopify_create_discount', label: 'Shopify: create discount code', summary: 'Create a percentage or fixed-amount discount code in Shopify.', doc: 'Leave the code blank to generate one. Retries reuse the same generated code. Choose a percentage or fixed amount in the shop currency, and optionally set a minimum order value, validity period, and usage limit. Discounts apply once per customer by default. Provides {{var.discount_code}} for use in an email or another action.', icon: 'cart', needs: 'Apps → Direct connections → Shopify', keywords: 'shopify discount coupon code', fields: [{ key: 'code', label: 'Code (leave blank to generate)', type: 'text', placeholder: 'WELCOME10' }, { key: 'title', label: 'Title in Shopify Admin', type: 'text', placeholder: 'Welcome discount for {{contact.name}}' }, { key: 'kind', label: 'Type', type: 'select', options: [['percent', 'Percent'], ['fixed', 'Fixed amount']], default: 'percent' }, { key: 'value', label: 'Value', type: 'text', default: '10', required: true }, { key: 'minimum', label: 'Minimum order value', type: 'text' }, { key: 'valid_days', label: 'Valid for (days)', type: 'number', default: 14 }, { key: 'usage_limit', label: 'Total usage limit', type: 'number' }, { key: 'once_per_customer', label: 'Once per customer', type: 'bool', default: true }, MAP_FIELD], provides: ['var.discount_code', 'var.discount_id'], sample: { kind: 'percent', value: '10', valid_days: 14 } }));
    meta(appMeta('Shopify', { type: 'shopify_get_order', label: 'Shopify: get order', summary: 'Retrieve a Shopify order by number or ID, including its status, fulfillment, total, and line items.', doc: 'Enter an order number such as #1001 or the full order ID. If no order is found, the workflow continues and {{var.shopify_found}} is false; check it with a condition. Provides shopify_order_status (paid, pending, refunded …), shopify_fulfillment (fulfilled, unfulfilled …), shopify_order_total, shopify_order_items, and shopify_order_email.', icon: 'cart', needs: 'Apps → Direct connections → Shopify', keywords: 'shopify order status fulfillment retrieve', fields: [{ key: 'order', label: 'Order (number or ID)', type: 'text', placeholder: '#1001  ·  {{event.order_number}}', required: true }, MAP_FIELD], provides: ['var.shopify_found', 'var.shopify_order_status', 'var.shopify_fulfillment', 'var.shopify_order_total', 'var.shopify_order_items', 'var.shopify_order_email'], sample: { order: '#1001' } }));

    // ---- WooCommerce ---------------------------------------------------------------------------------
    registerConnector(app, {
      key: 'woocommerce',
      name: 'WooCommerce',
      category: 'E-Commerce',
      icon: 'cart',
      description: 'Retrieve orders from a WooCommerce store.',
      credentials: 'Add the store address (https://…), Consumer Key, and Consumer Secret under Apps → Direct connections. Create read-only REST API credentials in WooCommerce.',
      guide: ['In WooCommerce, open Settings → Advanced → REST API and select “Add key” with Read permission.', 'Enter the Consumer Key (ck_…), Consumer Secret (cs_…), and store address here. The store must be available over HTTPS.'],
      fields: [
        { key: 'store_url', label: 'Store address', required: true, max: 200, pattern: /^https:\/\/[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{2,5})?(\/[\w.~-]+)*\/?$/i, patternHint: 'Enter https://my-store.com (without a path after /wp-json)', placeholder: 'https://my-store.com' },
        { key: 'consumer_key', label: 'Consumer Key', required: true, max: 80, pattern: /^ck_[a-f0-9]{20,60}$/i, patternHint: 'The key starts with ck_' },
        { key: 'consumer_secret', label: 'Consumer Secret', required: true, secret: true, max: 80, pattern: /^cs_[a-f0-9]{20,60}$/i, patternHint: 'The secret starts with cs_' },
      ],
      steps: ['WooCommerce: get order'],
      test: async (a, cfg) => {
        const r = await appCall(a, '', cfg, wooSpec, { path: '/orders', query: { per_page: 1 } });
        return `Connected — ${Array.isArray(r.data) ? 'orders are readable' : 'response received'}`;
      },
      actions: {
        woocommerce_get_order: async (a, cfg, run, step, vars) => {
          const id = text(step.order_id, vars).trim().replace(/^#/, '');
          if (!/^\d{1,12}$/.test(id)) throw new Error('Order number is invalid (digits only, for example 1234)');
          const r = await appCall(a, loc(run), cfg, wooSpec, { path: `/orders/${id}`, accept: [404] });
          if (r.status === 404) return { result: `WooCommerce: order ${id} not found`, vars: { woo_found: false } };
          const o = r.data ?? {};
          const items = (Array.isArray(o.line_items) ? o.line_items : []).slice(0, 20).map((l: any) => `${l.quantity}× ${l.name}`).join(', ');
          return saveResult(setVars({ result: `WooCommerce: order ${id} — ${o.status ?? ''}, ${o.total ?? ''} ${o.currency ?? ''}`.trim(), output: { id: o.id, status: o.status, total: o.total } }, { woo_found: true, woo_order_status: String(o.status ?? ''), woo_order_total: String(o.total ?? ''), woo_order_currency: String(o.currency ?? ''), woo_order_email: String(o.billing?.email ?? ''), woo_order_items: items, woo_payment_method: String(o.payment_method_title ?? o.payment_method ?? ''), woo_order_date: String(o.date_created_gmt ?? o.date_created ?? '') }), step, o.status);
        },
      },
    });
    meta(appMeta('WooCommerce', { type: 'woocommerce_get_order', label: 'WooCommerce: get order', summary: 'Retrieve a WooCommerce order, including its status, total, line items, and payment method.', doc: 'In WooCommerce, the order number is the order ID. If no order is found, the workflow continues and {{var.woo_found}} is false. Provides woo_order_status (pending, processing, completed, refunded …), woo_order_total, woo_order_items, woo_order_email, and woo_payment_method.', icon: 'cart', needs: 'Apps → Direct connections → WooCommerce', keywords: 'woocommerce woo order wordpress shop', fields: [{ key: 'order_id', label: 'Order number', type: 'text', placeholder: '1234  ·  {{event.order_id}}', required: true }, MAP_FIELD], provides: ['var.woo_found', 'var.woo_order_status', 'var.woo_order_total', 'var.woo_order_items', 'var.woo_order_email'], sample: { order_id: '1234' } }));

    // ---- Stripe (the sub-account's own key from Settings → Stripe) ----------------------------------------
    const stripeFor = (run: any): string => {
      const key = (app.services.stripeKey as ((loc: string) => string) | undefined)?.(run.location_id);
      if (!key) throw new Error('Stripe is not connected for this sub-account (Settings → Stripe).');
      return key;
    };
    const stripeCall = async <T>(fn: () => Promise<T>): Promise<T> => {
      try {
        return await fn();
      } catch (e) {
        if (e instanceof StripeError) throw new Error(e.message.startsWith('Stripe') ? e.message : `Stripe: ${e.message}`);
        throw e;
      }
    };
    const stripeActions = {
      stripe_create_customer: async (run: any, step: any, vars: Record<string, any>) => {
        const key = stripeFor(run);
        const email = text(step.email, vars).trim();
        const name = text(step.name, vars).trim();
        if (!email && !name) throw new Error('Email or name is required');
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Email address is invalid');
        if (step.reuse_existing !== false && email) {
          const found = await stripeCall(() => stripeRequest<any>(key, 'GET', '/v1/customers', { email, limit: 1 }));
          const c = found?.data?.[0];
          if (c) return saveResult(setVars({ result: `Stripe: customer ${c.id} already exists`, output: { id: c.id, created: false } }, { stripe_customer_id: c.id, stripe_customer_created: false }), step, c.id);
        }
        const phone = normalizePhone(text(step.phone, vars));
        const c = await stripeCall(() => stripeRequest<any>(key, 'POST', '/v1/customers', { email: email || undefined, name: name || undefined, phone: phone || undefined, description: short(text(step.description, vars), 300) || undefined, metadata: { ghl_contact_id: run.contact_id ?? '', ghl_location: run.location_id } }, { idempotencyKey: `ghl-cus-${stableId(run, step)}` }));
        return saveResult(setVars({ result: `Stripe: created customer ${c.id}`, output: { id: c.id, created: true } }, { stripe_customer_id: c.id, stripe_customer_created: true }), step, c.id);
      },
      stripe_create_payment_link: async (run: any, step: any, vars: Record<string, any>) => {
        const key = stripeFor(run);
        const name = short(requireText(text(step.name, vars), 'Product name'), 250);
        const amount = parseNumber(text(step.amount, vars));
        const cents = Math.round(amount * 100);
        if (!(cents >= 50)) throw new Error('Invalid amount (minimum 0.50)');
        if (cents > 99_999_999) throw new Error('Amount is too high');
        const currency = String(step.currency || 'eur').trim().toLowerCase();
        if (!/^[a-z]{3}$/.test(currency)) throw new Error('Invalid currency (for example, eur)');
        const interval = ['month', 'year', 'week'].includes(step.interval) ? step.interval : '';
        const redirect = text(step.redirect_url, vars).trim();
        if (redirect && !/^https:\/\/[^\s]{4,500}$/.test(redirect)) throw new Error('The redirect URL must start with https://');
        const id = stableId(run, step);
        const meta = { ghl_contact_id: run.contact_id ?? '', ghl_location: run.location_id };
        // Payment Links need a price: product → price → link, each with an idempotency key so a retried step creates no duplicates
        const product = await stripeCall(() => stripeRequest<any>(key, 'POST', '/v1/products', { name, metadata: meta }, { idempotencyKey: `ghl-prod-${id}` }));
        const price = await stripeCall(() => stripeRequest<any>(key, 'POST', '/v1/prices', { product: product.id, unit_amount: cents, currency, ...(interval ? { recurring: { interval } } : {}) }, { idempotencyKey: `ghl-price-${id}` }));
        const qty = Math.min(100, Math.max(0, Math.floor(Number(step.max_quantity) || 0)));
        const link = await stripeCall(() =>
          stripeRequest<any>(key, 'POST', '/v1/payment_links', { line_items: [{ price: price.id, quantity: 1, ...(qty > 1 ? { adjustable_quantity: { enabled: true, minimum: 1, maximum: qty } } : {}) }], ...(redirect ? { after_completion: { type: 'redirect', redirect: { url: redirect } } } : {}), metadata: meta }, { idempotencyKey: `ghl-link-${id}` }),
        );
        return saveResult(setVars({ result: `Stripe: payment link ${String(link.url ?? '').slice(0, 80)} (${(cents / 100).toFixed(2)} ${currency.toUpperCase()})`, output: { url: link.url, id: link.id, price: price.id } }, { stripe_payment_link: link.url, stripe_payment_link_id: link.id }), step, link.url);
      },
    };
    const stripeNeeds = 'Settings → Stripe (sub-account secret key)';
    meta(appMeta('Stripe', { type: 'stripe_create_customer', label: 'Stripe: create customer', summary: 'Create a Stripe customer or reuse an existing customer with the same email address.', doc: 'Uses the sub-account Stripe key. “Reuse existing customer” is enabled by default to prevent duplicates. Provides {{var.stripe_customer_id}}, which you can save to a contact field. A live key creates real Stripe customers.', icon: 'card', needs: stripeNeeds, keywords: 'stripe customer create', fields: [{ key: 'email', label: 'Email', type: 'text', default: '{{contact.email}}' }, { key: 'name', label: 'Name', type: 'text', default: '{{contact.name}}' }, { key: 'phone', label: 'Phone', type: 'text', default: '{{contact.phone}}' }, { key: 'description', label: 'Description', type: 'text' }, { key: 'reuse_existing', label: 'Reuse existing customer', type: 'bool', default: true }, MAP_FIELD], provides: ['var.stripe_customer_id', 'var.stripe_customer_created'], sample: { email: '{{contact.email}}', name: '{{contact.name}}' } }));
    meta(appMeta('Stripe', { type: 'stripe_create_payment_link', label: 'Stripe: create payment link', summary: 'Create a one-time or recurring Stripe payment link for an amount.', doc: 'Creates a product, price, and payment link. Retries do not create duplicates. Enter an amount with a period or comma, for example 49.90. Optionally set a subscription interval (week, month, or year), adjustable quantity, and a redirect after payment. Provides {{var.stripe_payment_link}} for a message or another action. The payment appears in Stripe; HyperLevel does not record it as an invoice. Use “Create invoice / payment link” in Payments for that. A live key creates real payment links.', icon: 'card', needs: stripeNeeds, keywords: 'stripe payment link checkout recurring', fields: [{ key: 'name', label: 'Product name', type: 'text', default: 'Consulting', required: true }, { key: 'amount', label: 'Amount', type: 'text', default: '49.90', required: true }, { key: 'currency', label: 'Currency', type: 'text', default: 'eur' }, { key: 'interval', label: 'Recurring', type: 'select', options: [['', 'One-time'], ['week', 'Weekly'], ['month', 'Monthly'], ['year', 'Yearly']], default: '' }, { key: 'max_quantity', label: 'Maximum selectable quantity (0 = fixed at 1)', type: 'number', default: 0 }, { key: 'redirect_url', label: 'Redirect after payment (https)', type: 'text' }, MAP_FIELD], provides: ['var.stripe_payment_link', 'var.stripe_payment_link_id'], sample: { name: 'Consulting', amount: '49.90', currency: 'eur' } }));

    // ---- Calendly ---------------------------------------------------------------------------------------
    registerConnector(app, {
      key: 'calendly',
      name: 'Calendly',
      category: 'Scheduling',
      icon: 'calendars',
      description: 'Cancel Calendly events from a workflow, for example after a cancellation in your CRM.',
      credentials: 'Add a Calendly personal access token under Apps → Direct connections, or connect through Nango.',
      guide: ['In Calendly, open Integrations & Apps → API & Webhooks and create a personal access token.', 'Get the event URI from a Calendly webhook (incoming webhook trigger: event.uri). Calendly requires a paid plan for webhook subscriptions.', 'In your workflow, choose “Calendly: cancel event”.'],
      fields: [{ key: 'token', label: 'Personal access token', secret: true, max: 1000, pattern: /^[\w.-]{30,1000}$/, patternHint: 'The token can contain letters, digits, periods, and hyphens' }, NANGO_FIELD],
      steps: ['Calendly: cancel event'],
      test: async (a, cfg) => {
        needToken(cfg, 'Calendly');
        const r = await appCall(a, '', cfg, calendlySpec, { path: '/users/me' });
        return `Connected as ${String(r.data?.resource?.name ?? 'Calendly')}`;
      },
      actions: {
        calendly_cancel_event: async (a, cfg, run, step, vars) => {
          needToken(cfg, 'Calendly');
          const id = calendlyEventId(text(step.event, vars));
          if (!id) throw new Error('Event ID is missing or invalid (use the URI from Calendly: …/scheduled_events/<id>)');
          const reason = short(text(step.reason, vars), 1000);
          await appCall(a, loc(run), cfg, calendlySpec, { method: 'POST', path: `/scheduled_events/${id}/cancellation`, body: reason ? { reason } : {} });
          return setVars({ result: `Calendly: canceled event ${id.slice(0, 8)}…` }, { calendly_cancelled: true });
        },
      },
    });
    meta(appMeta('Calendly', { type: 'calendly_cancel_event', label: 'Calendly: cancel event', summary: 'Cancel a Calendly event and optionally send the guest a reason.', doc: 'Enter an event ID or URI (…/scheduled_events/<id>), usually from a Calendly webhook using the “Incoming webhook” trigger (for example, {{event.payload.event}}). The reason is sent to the guest. Cancellation cannot be undone.', icon: 'calendars', needs: 'Apps → Direct connections → Calendly', keywords: 'calendly event cancel', fields: [{ key: 'event', label: 'Event (URI or ID)', type: 'text', placeholder: '{{event.payload.event}}', required: true }, { key: 'reason', label: 'Reason (sent to the guest)', type: 'textarea' }], provides: ['var.calendly_cancelled'], sample: { event: 'https://api.calendly.com/scheduled_events/00000000-0000-0000-0000-000000000000', reason: 'Unfortunately, this event needs to be canceled.' } }));

    // ---- Typeform ---------------------------------------------------------------------------------------
    registerConnector(app, {
      key: 'typeform',
      name: 'Typeform',
      category: 'Forms',
      icon: 'survey',
      description: 'Fetch Typeform responses and use them in a workflow.',
      credentials: 'Add a personal Typeform token with responses:read and forms:read permissions under Apps → Direct connections, or connect through Nango.',
      guide: ['In Typeform, open Account → Personal tokens and create a token with Responses: Read (and Forms: Read for question titles).', 'For EU accounts, use https://api.eu.typeform.com as the API address.', 'In your workflow, choose “Typeform: get response” and provide a response ID from a webhook, a search term, or leave it blank for the latest response.'],
      fields: [{ key: 'token', label: 'Personal access token', secret: true, max: 200, pattern: /^[\w.-]{20,200}$/ }, { key: 'base_url', label: 'API address (EU only)', max: 60, pattern: /^https:\/\/api(\.eu)?\.typeform\.com$/, patternHint: 'Use https://api.typeform.com or https://api.eu.typeform.com', placeholder: 'https://api.eu.typeform.com' }, NANGO_FIELD],
      steps: ['Typeform: get response'],
      test: async (a, cfg) => {
        needToken(cfg, 'Typeform');
        const r = await appCall(a, '', cfg, typeformSpec, { path: '/me' });
        return `Connected as ${String(r.data?.alias || r.data?.email || 'Typeform')}`;
      },
      actions: {
        typeform_get_response: async (a, cfg, run, step, vars) => {
          needToken(cfg, 'Typeform');
          const form = text(step.form_id, vars).trim();
          if (!/^[A-Za-z0-9]{4,30}$/.test(form)) throw new Error('Form ID is missing or invalid (found in the Typeform URL …/to/<id>)');
          const rid = text(step.response_id, vars).trim();
          const q = text(step.query, vars).trim();
          if (rid && !/^[\w-]{3,100}$/.test(rid)) throw new Error('Response ID is invalid');
          const r = await appCall(a, loc(run), cfg, typeformSpec, { path: `/forms/${form}/responses`, query: { page_size: 1, ...(rid ? { included_response_ids: rid } : {}), ...(q && !rid ? { query: q.slice(0, 200) } : {}) } });
          const item = r.data?.items?.[0];
          if (!item) return { result: `Typeform: no response found${rid ? ` (${rid.slice(0, 20)})` : q ? ` for “${q.slice(0, 30)}”` : ''}`, vars: { typeform_found: false } };
          // titles of the questions from the form definition (best effort – needs forms:read)
          const titles: Record<string, string> = {};
          try {
            const def = await appCall(a, loc(run), cfg, typeformSpec, { path: `/forms/${form}` });
            for (const f of Array.isArray(def.data?.fields) ? def.data.fields : []) if (f?.id) titles[String(f.id)] = short(f.title, 120);
          } catch {
            /* refs only */
          }
          const { byRef, lines } = typeformAnswers(item, titles);
          return saveResult(setVars({ result: `Typeform: response ${String(item.response_id).slice(0, 12)} (${Object.keys(byRef).length} answers)`, output: { response_id: item.response_id, submitted_at: item.submitted_at, answers: byRef } }, { typeform_found: true, typeform: byRef, typeform_text: lines, typeform_response_id: item.response_id, typeform_submitted_at: item.submitted_at, typeform_hidden: item.hidden ?? {}, typeform_score: item.calculated?.score ?? '' }), step, lines);
        },
      },
    });
    meta(appMeta('Typeform', { type: 'typeform_get_response', label: 'Typeform: get response', summary: 'Fetch a Typeform response by ID, search term, or latest response and expose it as variables.', doc: 'Use the form ID from the Typeform URL. Enter a response ID (for example, from a Typeform webhook) to fetch that response. Otherwise, enter a search term (such as the contact email) to find the first match, or leave both blank to fetch the latest response. Answers are available as {{var.typeform.<reference>}} (reference is set in Typeform → question → Settings) and together as {{var.typeform_text}} (“Question: Answer”).', icon: 'survey', needs: 'Apps → Direct connections → Typeform', keywords: 'typeform response form survey', fields: [{ key: 'form_id', label: 'Form ID', type: 'text', required: true, placeholder: 'AbC123xY' }, { key: 'response_id', label: 'Response ID', type: 'text', placeholder: '{{event.form_response.token}}' }, { key: 'query', label: 'Or search responses', type: 'text', placeholder: '{{contact.email}}' }, MAP_FIELD], provides: ['var.typeform_found', 'var.typeform', 'var.typeform_text', 'var.typeform_response_id', 'var.typeform_hidden'], sample: { form_id: 'AbC123xY', query: '{{contact.email}}' } }));

    // ---- Zoom (Server-to-Server OAuth) --------------------------------------------------------------------
    registerConnector(app, {
      key: 'zoom',
      name: 'Zoom',
      category: 'Scheduling',
      icon: 'video',
      description: 'Schedule Zoom meetings from a workflow and share the join link.',
      credentials: 'Add the Account ID, Client ID, and Client Secret from a Zoom Server-to-Server OAuth app (Zoom App Marketplace, meeting:write:meeting:admin permission), plus the host email, under Apps → Direct connections. You can also connect through Nango.',
      guide: ['In marketplace.zoom.us, open Develop → Build App → Server-to-Server OAuth and enable meeting:write:meeting:admin.', 'Enter the Account ID, Client ID, and Client Secret, then set a Zoom user email as the host.', 'In your workflow, choose “Zoom: create meeting” and send {{var.zoom_join_url}} to the contact.'],
      fields: [
        { key: 'account_id', label: 'Account ID', max: 60, pattern: /^[\w-]{10,60}$/, patternHint: 'Letters, digits, hyphens, and underscores' },
        { key: 'client_id', label: 'Client ID', max: 60, pattern: /^[\w-]{10,60}$/, patternHint: 'Letters, digits, hyphens, and underscores' },
        { key: 'client_secret', label: 'Client secret', secret: true, max: 100, pattern: /^[\w-]{10,100}$/, patternHint: 'Letters, digits, hyphens, and underscores' },
        { key: 'default_host', label: 'Host (email)', max: 200, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, patternHint: 'Email address of a Zoom user', help: 'Server-to-Server apps do not have their own user; specify a host.' },
        NANGO_FIELD,
      ],
      steps: ['Zoom: create meeting'],
      test: async (a, cfg) => {
        if (usesNango(cfg)) {
          const r = await appCall(a, '', cfg, zoomSpec, { path: '/users/me' });
          return `Connected as ${String(r.data?.email ?? 'Zoom')}`;
        }
        if (!cfg.account_id || !cfg.client_id || !cfg.client_secret) throw new Error('Zoom: enter the Account ID, Client ID, and Client Secret');
        await zoomToken(a, '', cfg);
        return 'Connected — credentials are valid';
      },
      actions: {
        zoom_create_meeting: async (a, cfg, run, step, vars) => {
          const direct = !usesNango(cfg);
          if (direct && !(cfg.account_id && cfg.client_id && cfg.client_secret)) throw new Error('Zoom: credentials are missing (Apps → Direct connections)');
          const topic = short(requireText(text(step.topic, vars), 'Topic'), 200);
          const { start, minutes } = whenOf(app, loc(run), step, vars);
          const host = text(step.host, vars).trim() || cfg.default_host || 'me';
          if (host !== 'me' && !/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(host) && !/^[\w-]{10,40}$/.test(host)) throw new Error('Host is invalid (use an email address or user ID)');
          const body = { topic, type: 2, start_time: start.toISOString().replace(/\.\d{3}Z$/, 'Z'), duration: minutes, timezone: tzOf(app, loc(run)), agenda: short(text(step.agenda, vars), 2000), settings: { waiting_room: step.waiting_room !== false, join_before_host: false, host_video: true, participant_video: true } };
          const headers = direct ? { authorization: `Bearer ${await zoomToken(a, loc(run), cfg)}` } : undefined;
          const r = await appCall(a, loc(run), cfg, zoomSpec, { method: 'POST', path: `/users/${encodeURIComponent(host)}/meetings`, body, headers });
          const url = r.data?.join_url;
          if (!url) throw new Error('Zoom: response did not include a join link');
          return saveResult(setVars({ result: `Zoom: created meeting ${r.data?.id} at ${start.toISOString()}`, output: { id: r.data?.id, join_url: url } }, { zoom_join_url: url, zoom_meeting_id: String(r.data?.id ?? ''), zoom_password: String(r.data?.password ?? '') }), step, url);
        },
      },
    });
    meta(appMeta('Zoom', { type: 'zoom_create_meeting', label: 'Zoom: create meeting', summary: 'Schedule a Zoom meeting and return its join link.', doc: 'Set the topic, start time (in a number of hours or days, or at a specific date and time), and duration. Leave the host blank to use the connection default. The waiting room is enabled by default. The step provides {{var.zoom_join_url}}, {{var.zoom_meeting_id}}, and {{var.zoom_password}}. Retrying after a failure can create a second meeting because Zoom does not provide idempotency for this action.', icon: 'video', needs: 'Apps → Direct connections → Zoom', keywords: 'zoom meeting video call event link', fields: [{ key: 'topic', label: 'Topic', type: 'text', default: 'Call with {{contact.name}}', required: true }, { key: 'agenda', label: 'Description', type: 'textarea' }, ...WHEN_FIELDS, { key: 'host', label: 'Host (email, blank = default)', type: 'text' }, { key: 'waiting_room', label: 'Waiting room', type: 'bool', default: true }, MAP_FIELD], provides: ['var.zoom_join_url', 'var.zoom_meeting_id', 'var.zoom_password'], sample: { topic: 'Call with {{contact.name}}', when: 'in', amount: 2, unit: 'days', time: '10:00', duration: 30 } }));

    app.services.workflowActions = { ...(app.services.workflowActions ?? {}), ...stripeActions };
    registerActionMeta(app, metas);
  },
};
