import { HOOK_ACTIONS, HOOK_TRIGGERS, type HookField } from './rest-hooks.js';
import { APP_VERSION } from '../version.js';
import { SEPA_DOCS } from './openapi-sepa.js';
import { STORE_DOCS } from './openapi-store.js';

/**
 * OpenAPI 3.1 description of the public REST API and the REST hooks, generated from a
 * hand-written route catalogue (tests check every documented path exists in the router),
 * plus a dependency-free HTML reference page.
 */

type Schema = Record<string, any>;
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const arr = (items: Schema) => ({ type: 'array', items });
const s = (description?: string, extra: Schema = {}) => ({ type: 'string', ...(description ? { description } : {}), ...extra });
const n = (description?: string, extra: Schema = {}) => ({ type: 'number', ...(description ? { description } : {}), ...extra });
const i = (description?: string) => ({ type: 'integer', ...(description ? { description } : {}) });
const b = (description?: string) => ({ type: 'boolean', ...(description ? { description } : {}) });
const obj = (properties: Record<string, Schema>, required: string[] = [], extra: Schema = {}) => ({ type: 'object', properties, ...(required.length ? { required } : {}), ...extra });
const anyObj = (description?: string) => ({ type: 'object', additionalProperties: true, ...(description ? { description } : {}) });

export interface Param {
  name: string;
  in: 'path' | 'query' | 'header';
  description?: string;
  required?: boolean;
  schema?: Schema;
}

export interface RouteDoc {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  /** OpenAPI path, e.g. /api/contacts/{id} */
  path: string;
  tag: string;
  summary: string;
  description?: string;
  /** key = Bearer API key (default), public = no auth, signed = public with signature/secret in the URL */
  auth?: 'key' | 'public' | 'signed';
  query?: Param[];
  body?: Schema;
  response?: Schema;
  operationId?: string;
}

const q = (name: string, description: string, schema: Schema = { type: 'string' }): Param => ({ name, in: 'query', description, schema });

const SCHEMAS: Record<string, Schema> = {
  Error: obj({ error: s('Error message (English)') }, ['error']),
  Ok: obj({ ok: b() }),
  Contact: obj({
    id: s(),
    first_name: s(),
    last_name: s(),
    email: s(),
    phone: s('E.164, z. B. +4915112345678'),
    company: s(),
    address: s(),
    city: s(),
    postal_code: s(),
    country: s(),
    website: s(),
    source: s(),
    date_of_birth: { type: ['string', 'null'], description: 'YYYY-MM-DD' },
    tags: arr(s()),
    custom: anyObj('Custom fields { key: value }'),
    dnd: i('1 = do not disturb'),
    assigned_to: s('User ID'),
    created_at: s(undefined, { format: 'date-time' }),
    updated_at: s(undefined, { format: 'date-time' }),
  }),
  ContactInput: obj({
    first_name: s(),
    last_name: s(),
    name: s('When creating only: split into first and last name (unless first_name/last_name are provided)'),
    email: s(),
    phone: s(),
    company: s(),
    address: s(),
    city: s(),
    postal_code: s(),
    country: s(),
    website: s(),
    source: s(),
    date_of_birth: s(),
    tags: arr(s()),
    custom: anyObj(),
    dnd: b(),
  }),
  Task: obj({ id: s(), contact_id: s(), title: s(), description: s(), due_at: s(undefined, { format: 'date-time' }), done: i(), assigned_to: s(), completed_at: s(), created_at: s() }),
  TaskInput: obj({ contact_id: s(), title: s(), description: s(), due_at: s(undefined, { format: 'date-time' }), assigned_to: s() }, ['title']),
  TaskPatch: obj({ title: s(), description: s(), due_at: s(undefined, { format: 'date-time' }), assigned_to: s(), done: b('true = completed (triggers task.completed), false = reopen') }),
  Note: obj({ id: s(), contact_id: s(), body: s(), user_id: s(), created_at: s() }),
  Stage: obj({ id: s(), name: s() }),
  Pipeline: obj({ id: s(), name: s(), stages: arr(ref('Stage')), created_at: s() }),
  Opportunity: obj({ id: s(), pipeline_id: s(), stage_id: s(), contact_id: s(), name: s(), value: n('Wert in Euro'), status: s(undefined, { enum: ['open', 'won', 'lost', 'abandoned'] }), assigned_to: s(), source: s(), created_at: s(), updated_at: s() }),
  OpportunityInput: obj({ pipeline_id: s(), stage_id: s(), contact_id: s(), contact: ref('ContactInput'), name: s(), value: n(), status: s(undefined, { enum: ['open', 'won', 'lost', 'abandoned'] }), assigned_to: s(), source: s() }, ['pipeline_id']),
  Calendar: obj({ id: s(), name: s(), slug: s(), duration: i("Minutes"), timezone: s() }),
  Appointment: obj({ id: s(), calendar_id: s(), contact_id: s(), title: s(), start_at: s(undefined, { format: 'date-time' }), end_at: s(undefined, { format: 'date-time' }), status: s(undefined, { enum: ['confirmed', 'cancelled', 'showed', 'noshow'] }), notes: s() }),
  MessageInput: obj({ contact_id: s(), channel: s(undefined, { enum: ['email', 'sms', 'chat', 'whatsapp', 'messenger', 'instagram', 'telegram', 'discord', 'push'] }), subject: s('Email subject or push notification title'), body: s(), isHtml: b(), media_url: s('Telegram: HTTPS link to an image, PDF, audio, or video'), url: s('Push: link opened when tapped') }, ['contact_id', 'body']),
  Message: obj({ id: s(), conversation_id: s(), channel: s(), direction: s(), subject: s(), body: s(), status: s(), created_at: s() }),
  Workflow: obj({ id: s(), name: s(), status: s(undefined, { enum: ['draft', 'active', 'paused'] }), trigger: anyObj(), steps: arr(anyObj()), created_at: s() }),
  LineItem: obj({ name: s(), description: s(), qty: n(), price_cents: i('Netto je Einheit in Cent'), tax_rate: n("Percent") }, ['name']),
  Invoice: obj({
    id: s(),
    kind: s(undefined, { enum: ['invoice', 'estimate', 'credit_note'] }),
    number: s('Leave blank for drafts; the number is assigned when the document is finalized'),
    contact_id: s(),
    title: s(),
    items: arr(ref('LineItem')),
    currency: s(),
    total_cents: i(),
    status: s(undefined, { enum: ['draft', 'sent', 'paid', 'void', 'accepted'] }),
    state: s('Derived state (credited: fully credited, nothing paid; closed and stored as void)', { enum: ['draft', 'open', 'partially_paid', 'paid', 'cancelled', 'credited', 'discarded', 'accepted'] }),
    doc_title: s('Invoice, progress invoice, final invoice, cancellation invoice, credit note, or quote'),
    locked: b('Finalized: contents cannot be changed'),
    finalised_at: s(undefined, { format: 'date-time' }),
    doc_hash: s('SHA-256 of the snapshot'),
    open_cents: i('Outstanding balance (total minus payments, credits, and deducted progress payments)'),
    days_overdue: i('Calendar days past due in the sub-account time zone (0 on the due date or when nothing is outstanding)'),
    paid_cents: i(),
    tax_mode: s(undefined, { enum: ['standard', 'small_business', 'reverse_charge', 'ig_supply', 'export', 'tax_free'] }),
    tax_note: s('Required text for special tax treatment'),
    supply_from: s('Service date (YYYY-MM-DD)'),
    supply_to: s('End of the service period'),
    buyer_vat_id: s(),
    leitweg_id: s(),
    buyer_ref: s(),
    skonto_percent: n(),
    skonto_days: i(),
    inv_type: s(undefined, { enum: ['standard', 'partial', 'final'] }),
    credit_type: s('Only used when kind=credit_note', { enum: ['storno', 'credit'] }),
    ref_id: s('Reference: original invoice (cancellation or credit note) or quote'),
    due_at: s(),
    url: s('Customer link'),
    pdf_url: s(),
  }),
  InvoiceInput: obj(
    {
      kind: s(undefined, { enum: ['invoice', 'estimate'] }),
      contact_id: s(),
      title: s(),
      items: arr(ref('LineItem')),
      currency: s(),
      due_at: s(),
      notes: s(),
      tax_mode: s(undefined, { enum: ['standard', 'small_business', 'reverse_charge', 'ig_supply', 'export', 'tax_free'] }),
      tax_note: s(),
      supply_from: s(),
      supply_to: s(),
      buyer_vat_id: s(),
      leitweg_id: s(),
      buyer_ref: s(),
      skonto_percent: n(),
      skonto_days: i(),
      inv_type: s(undefined, { enum: ['standard', 'partial', 'final'] }),
      deduct_ids: arr(s()),
    },
    ['items'],
  ),
  Product: obj({ id: s(), name: s(), description: s(), price_cents: i(), currency: s() }),
  Tag: obj({ id: s(), name: s(), count: i() }),
  CustomField: obj({ id: s(), key: s(), label: s(), type: s(), options: arr(s()) }),
  Webhook: obj({ id: s(), url: s(), events: arr(s()), secret: s(), active: i(), last_status: s() }),
  HookTrigger: obj({ key: s(undefined, { enum: HOOK_TRIGGERS.map((t) => t.key) }), label: s(), description: s(), events: arr(s()), filters: arr(obj({ key: s(), label: s() })) }),
  HookSubscriptionInput: obj(
    {
      target_url: s('Target URL (also accepted as hookUrl, url, or targetUrl)'),
      event: s('Trigger key', { enum: HOOK_TRIGGERS.map((t) => t.key) }),
      filters: obj({ tag: s(), pipeline_id: s(), stage_id: s(), form_id: s(), calendar_id: s(), product_id: s(), channel: s(), events: arr(s()) }),
      source: s(undefined, { enum: ['zapier', 'make', 'n8n', 'api'] }),
      label: s(),
    },
    ['target_url', 'event'],
  ),
  HookSubscription: obj({ id: s(), event: s(), target_url: s(), filters: anyObj(), secret: s('Use to verify x-pghl-signature'), source: s(), label: s(), status: s(undefined, { enum: ['active', 'paused', 'disabled'] }), disabled_reason: s(), last_status: s(), last_delivery_at: s(), created_at: s() }),
  HookPayload: obj({
    id: s('Event ID (shared by all subscriptions for an event, for deduplication)'),
    event: s('Trigger key'),
    type: s('Original event type, for example contact.tag_added'),
    location_id: s(),
    occurred_at: s(undefined, { format: 'date-time' }),
    contact_id: { type: ['string', 'null'] },
    contact: { anyOf: [ref('Contact'), { type: 'null' }] },
    data: anyObj('Raw event data'),
  }),
  HookDelivery: obj({ id: s(), hook_id: s(), target_url: s(), event_id: s(), event: s(), type: s(), status: s(undefined, { enum: ['pending', 'success', 'retrying', 'failed', 'gone', 'cancelled'] }), attempts: i(), next_attempt_at: s(), response_status: i(), error: s(), duration_ms: i(), created_at: s() }),
};

const fieldSchema = (f: HookField): Schema => {
  const base: Schema =
    f.type === 'number' ? { type: 'number' }
    : f.type === 'boolean' ? { type: 'boolean' }
    : f.type === 'array' ? { oneOf: [arr(f.key === 'items' ? anyObj() : s()), s()] }
    : f.type === 'object' ? anyObj()
    : f.type === 'datetime' ? { type: 'string', format: 'date-time' }
    : { type: 'string' };
  return { ...base, title: f.label, ...(f.help ? { description: f.help } : {}), ...(f.choices ? { enum: f.choices } : {}) };
};

const ID = (what: string) => `ID ${what}`;
const LIST_CONTACT_QUERY = [q('q', 'Search text (name, email, phone, company)'), q('tag', 'Only contacts with this tag (repeatable)'), q('notTag', 'Exclude contacts with this tag'), q('sort', 'name | activity'), q('limit', 'Maximum 500', { type: 'integer' }), q('offset', 'Result offset', { type: 'integer' })];

/** The catalogue: one entry per documented operation. */
export const ROUTE_DOCS: RouteDoc[] = [
  // Sub-Account
  { method: 'get', path: '/api/location', tag: "Sub-account", summary: 'Sub-account for this key (name, time zone, settings without secrets)' },
  { method: 'get', path: '/api/hooks/me', tag: "Sub-account", summary: 'Test the connection (for Zapier, Make, or n8n)', response: obj({ ok: b(), location: obj({ id: s(), name: s(), timezone: s() }), label: s() }) },
  { method: 'get', path: '/api/search', tag: "Sub-account", summary: 'Quick search across contacts and deals', query: [q('q', 'Search text')] },

  // Contacts
  { method: 'get', path: '/api/contacts', tag: "Contacts", summary: 'Search and list contacts', query: LIST_CONTACT_QUERY, response: obj({ total: i(), contacts: arr(ref('Contact')) }) },
  { method: 'post', path: '/api/contacts', tag: "Contacts", summary: 'Create or merge a contact (matching email or phone)', body: ref('ContactInput'), response: ref('Contact') },
  { method: 'get', path: '/api/contacts/{id}', tag: "Contacts", summary: 'Get a contact with notes, tasks, and activities', response: ref('Contact') },
  { method: 'patch', path: '/api/contacts/{id}', tag: "Contacts", summary: 'Update a contact (tags replaces the list)', body: ref('ContactInput'), response: ref('Contact') },
  { method: 'delete', path: '/api/contacts/{id}', tag: "Contacts", summary: 'Delete a contact', response: ref('Ok') },
  { method: 'post', path: '/api/contacts/{id}/tags', tag: "Contacts", summary: 'Add or remove tags', body: obj({ add: arr(s()), remove: arr(s()) }), response: ref('Contact') },
  { method: 'post', path: '/api/contacts/{id}/notes', tag: "Contacts", summary: 'Add a note', body: obj({ body: s() }, ['body']), response: ref('Note') },
  { method: 'get', path: '/api/contacts/{id}/messages', tag: "Contacts", summary: 'Get a contact message history' },
  { method: 'post', path: '/api/contacts/import', tag: "Contacts", summary: 'Import a CSV file', body: obj({ csv: s('CSV text with a header row'), mapping: anyObj('Column → field'), tags: s('Additional comma-separated tags') }, ['csv']) },
  { method: 'get', path: '/api/contacts/export.csv', tag: "Contacts", summary: 'Export contacts as CSV (uses the same filters as the list)', query: LIST_CONTACT_QUERY },
  { method: 'delete', path: '/api/notes/{id}', tag: "Contacts", summary: "Delete note" },

  // Tasks
  { method: 'get', path: '/api/tasks', tag: "Tasks", summary: 'List tasks (open, completed, or all)', query: [q('status', 'open (default) | done | all')], response: arr(ref('Task')) },
  { method: 'post', path: '/api/tasks', tag: "Tasks", summary: 'Create a task', body: ref('TaskInput'), response: ref('Task') },
  { method: 'patch', path: '/api/tasks/{id}', tag: "Tasks", summary: 'Update or complete a task (`done: true` triggers task.completed)', body: ref('TaskPatch'), response: ref('Task') },
  { method: 'delete', path: '/api/tasks/{id}', tag: "Tasks", summary: "Delete task" },

  // Pipelines & deals
  { method: 'get', path: '/api/pipelines', tag: 'Pipelines & Deals', summary: 'List pipelines and stages', response: arr(ref('Pipeline')) },
  { method: 'post', path: '/api/pipelines', tag: 'Pipelines & Deals', summary: 'Create a pipeline', body: obj({ name: s(), stages: arr(obj({ id: s(), name: s() })) }, ['name']) },
  { method: 'patch', path: '/api/pipelines/{id}', tag: 'Pipelines & Deals', summary: 'Update a pipeline', body: obj({ name: s(), stages: arr(ref('Stage')) }) },
  { method: 'delete', path: '/api/pipelines/{id}', tag: 'Pipelines & Deals', summary: 'Delete a pipeline' },
  { method: 'get', path: '/api/opportunities', tag: 'Pipelines & Deals', summary: 'Opportunities', query: [q('pipeline_id', 'Pipeline'), q('status', 'open | won | lost | abandoned | all')], response: arr(ref('Opportunity')) },
  { method: 'post', path: '/api/opportunities', tag: 'Pipelines & Deals', summary: 'Create a deal (contact_id or contact)', body: ref('OpportunityInput'), response: ref('Opportunity') },
  { method: 'patch', path: '/api/opportunities/{id}', tag: 'Pipelines & Deals', summary: 'Update a deal stage, status, or value', body: obj({ stage_id: s(), pipeline_id: s(), status: s(), value: n(), name: s(), assigned_to: s() }), response: ref('Opportunity') },
  { method: 'delete', path: '/api/opportunities/{id}', tag: 'Pipelines & Deals', summary: 'Delete a deal' },

  // Calendars
  { method: 'get', path: '/api/calendars', tag: 'Calendars & appointments', summary: "List calendars", response: arr(ref('Calendar')) },
  { method: 'get', path: '/api/appointments', tag: 'Calendars & appointments', summary: 'List appointments in a time range', query: [q('from', 'Start date (ISO)'), q('to', 'End date (ISO)'), q('calendar_id', "Calendar ID")], response: arr(ref('Appointment')) },
  { method: 'post', path: '/api/appointments', tag: 'Calendars & appointments', summary: 'Create an appointment (duration and title come from the calendar; set blocked: true to block the time from start_at to end_at)', body: obj({ calendar_id: s(), contact_id: s(), contact: ref('ContactInput'), start_at: s('Start time (ISO, also accepted as start)', { format: 'date-time' }), notes: s(), force: b('Create even outside available hours'), blocked: b('Create a blocked time instead of an appointment'), end_at: s('Only with blocked: end time (ISO, also accepted as end)', { format: 'date-time' }), title: s('Only used with blocked') }, ['calendar_id', 'start_at']), response: ref('Appointment') },
  { method: 'patch', path: '/api/appointments/{id}', tag: 'Calendars & appointments', summary: 'Update or reschedule an appointment, or change its status', body: obj({ status: s(undefined, { enum: ['confirmed', 'cancelled', 'showed', 'noshow'] }), start_at: s('New start time (ISO, also accepted as start); duration stays the same unless end_at is included', { format: 'date-time' }), end_at: s('New end time (ISO, also accepted as end)', { format: 'date-time' }), title: s(), notes: s() }) },
  { method: 'get', path: '/api/public/calendars/{slug}/slots', tag: 'Public', summary: 'List available time slots on a booking page', auth: 'public' },
  { method: 'post', path: '/api/public/calendars/{slug}/book', tag: 'Public', summary: 'Book an appointment through a booking page', auth: 'public', body: obj({ start: s('Start time for an available slot (ISO, from /slots)', { format: 'date-time' }), first_name: s(), last_name: s(), name: s('If first_name/last_name are not provided, split this value'), email: s(), phone: s(), notes: s() }, ['start', 'email']) },

  // Messages
  { method: 'post', path: '/api/messages', tag: "Messages", summary: 'Send a message (email, SMS, chat, WhatsApp, Messenger, Instagram, Telegram, Discord, or push)', body: ref('MessageInput'), response: ref('Message') },
  { method: 'get', path: '/api/conversations', tag: "Messages", summary: "List conversations", query: [q('channel', 'Filter by channel')] },
  { method: 'get', path: '/api/conversations/{id}/messages', tag: "Messages", summary: 'List messages in a conversation' },

  // Workflows
  { method: 'get', path: '/api/workflows', tag: 'Workflows', summary: 'Workflows', response: arr(ref("workflow")) },
  { method: 'post', path: '/api/workflows/{id}/enroll', tag: 'Workflows', summary: 'Enroll contacts in an active workflow', body: obj({ contact_ids: arr(s()) }, ['contact_ids']), response: obj({ enrolled: i() }) },
  { method: 'post', path: '/hooks/workflow/{id}', tag: 'Incoming webhooks', summary: 'Legacy webhook trigger (JSON with email, phone, first_name …, tags)', auth: 'signed', query: [q('key', 'Key from the workflow URL')] },
  {
    method: 'post',
    path: '/hooks/in/{token}',
    tag: 'Incoming webhooks',
    summary: '“Receive webhook”: arbitrary JSON with field mapping',
    description: 'Find the URL in the workflow trigger. Optionally verify the raw body with HMAC-SHA256 in the `X-Signature-256: sha256=<hex>` header (also `X-Hub-Signature-256` or `X-Pghl-Hmac`). Rate limited per URL (default 60/minute); excess requests receive 429.',
    auth: 'signed',
    body: anyObj('Arbitrary JSON'),
    response: obj({ ok: b(), contactId: s(), created: b(), enrolled: b(), captured: b() }),
  },

  // Templates & campaigns
  { method: 'get', path: '/api/templates', tag: 'Templates & campaigns', summary: 'List email and SMS templates' },
  { method: 'post', path: '/api/templates', tag: 'Templates & campaigns', summary: 'Create a template', body: obj({ name: s(), channel: s(), subject: s(), body: s(), design: anyObj() }) },
  { method: 'get', path: '/api/campaigns', tag: 'Templates & campaigns', summary: "List campaigns" },
  { method: 'post', path: '/api/campaigns/{id}/send', tag: 'Templates & campaigns', summary: 'Send or schedule a campaign', body: obj({ scheduled_at: s() }) },
  { method: 'get', path: '/api/campaigns/{id}/ab', tag: 'Templates & campaigns', summary: 'Get campaign A/B test results by variant' },
  { method: 'post', path: '/api/campaigns/{id}/ab/winner', tag: 'Templates & campaigns', summary: 'Choose an A/B test winner now (automatic if key is omitted)', body: obj({ key: s('Variant A–D') }) },
  { method: 'post', path: '/api/campaigns/{id}/resend', tag: 'Templates & campaigns', summary: 'Schedule or send a reminder to people who did not open the campaign', body: obj({ subject: s(), after_hours: n(), sender_name: s(), now: b() }) },
  { method: 'get', path: '/api/email-gallery', tag: 'Templates & campaigns', summary: 'Browse ready-to-use email designs', query: [q('q', 'Search terms'), q('category', "Category")] },
  { method: 'get', path: '/api/segments', tag: "Segments", summary: 'List saved behavioral segments and their member counts' },
  { method: 'post', path: '/api/segments', tag: "Segments", summary: "Create a segment", body: obj({ name: s(), description: s(), definition: anyObj('Group of conditions (AND/OR)'), watch: b('Watch joins and leaves for workflows') }, ['name']) },
  { method: 'post', path: '/api/segments/count', tag: "Segments", summary: 'Count contacts for an unsaved segment definition', body: obj({ definition: anyObj() }) },
  { method: 'get', path: '/api/deliverability/reputation', tag: "Deliverability", summary: 'Get bounce, complaint, and unsubscribe rates by campaign, domain, and week, with warnings', query: [q('days', '7–365 (default 90)')] },

  // Forms
  { method: 'get', path: '/api/forms', tag: "Forms", summary: "Forms" },
  { method: 'get', path: '/api/forms/{id}/submissions', tag: "Forms", summary: 'List form submissions' },
  { method: 'get', path: '/api/forms/templates', tag: "Forms", summary: 'List form templates' },
  { method: 'post', path: '/api/forms/templates/{id}/use', tag: "Forms", summary: 'Create a form from a template', body: obj({ name: s(), product_id: s() }) },
  { method: 'get', path: '/api/forms/{id}/analytics', tag: "Forms", summary: 'Get per-field views, drop-offs, duration, and funnel analytics', query: [q('days', '7, 30, 90, or 180 (default 30)')] },
  { method: 'post', path: '/api/public/forms/{id}/submit', tag: 'Public', summary: 'Submit a form', auth: 'public', body: anyObj('Field values') },

  // Payments
  { method: 'get', path: '/api/invoices', tag: "Invoices & products", summary: 'List invoices, credit notes, and quotes', query: [q('kind', 'invoice (default), credit_note, or estimate')], response: arr(ref('Invoice')) },
  { method: 'post', path: '/api/invoices', tag: "Invoices & products", summary: 'Create an invoice or quote draft', body: ref('InvoiceInput'), response: ref('Invoice') },
  { method: 'get', path: '/api/invoices/{id}', tag: "Invoices & products", summary: "Invoice", response: ref('Invoice') },
  { method: 'patch', path: '/api/invoices/{id}', tag: "Invoices & products", summary: 'Update an invoice (finalized invoices allow only the note, due date, or payment link; otherwise 409) or change its status (follows the state machine)', body: obj({ status: s(undefined, { enum: ['draft', 'sent', 'paid', 'void', 'accepted'] }), items: arr(ref('LineItem')), due_at: s(), recurring: anyObj() }) },
  { method: 'post', path: '/api/invoices/{id}/send', tag: "Invoices & products", summary: 'Send an invoice by email' },
  { method: 'post', path: '/api/invoices/{id}/finalise', tag: "Invoices & products", summary: 'Finalize: assign a number, lock contents, and store a snapshot with SHA-256', response: ref('Invoice') },
  { method: 'get', path: '/api/invoices/{id}/precheck', tag: "Invoices & products", summary: 'Check what blocks finalization (errors) or raises a warning' },
  { method: 'post', path: '/api/invoices/{id}/storno', tag: "Invoices & products", summary: 'Create a cancellation invoice (separate number, negative amounts)', body: obj({ reason: s(), send: b('Send the cancellation invoice by email now') }) },
  { method: 'post', path: '/api/invoices/{id}/credit-note', tag: "Invoices & products", summary: 'Create a credit note draft for a finalized invoice', body: obj({ items: arr(ref('LineItem')), reason: s() }) },
  { method: 'post', path: '/api/invoices/{id}/convert', tag: "Invoices & products", summary: 'Convert a quote to an invoice draft with a reference', body: obj({ inv_type: s(undefined, { enum: ['standard', 'partial', 'final'] }) }) },
  { method: 'get', path: '/api/invoices/{id}/payments', tag: "Invoices & products", summary: 'List payments for an invoice' },
  { method: 'post', path: '/api/invoices/{id}/payments', tag: "Invoices & products", summary: 'Record a payment (including partial payment or cash discount)', body: obj({ amount_cents: i(), paid_at: s(undefined, { format: 'date-time' }), method: s(), note: s(), skonto: b() }) },
  { method: 'post', path: '/api/invoices/{id}/payments/{pid}/revert', tag: "Invoices & products", summary: 'Reverse a payment (adds a counter-entry; nothing is deleted)' },
  { method: 'get', path: '/api/invoices/{id}/pdf', tag: "Invoices & products", summary: 'Get the invoice PDF (DIN 5008, GiroCode) from the server' },
  { method: 'get', path: '/api/invoices/{id}/xrechnung', tag: "Invoices & products", summary: 'Get XRechnung 3.0 as XML (syntax=cii|ubl, format=json for JSON)', query: [q('syntax', 'cii (default) or ubl'), q('format', 'json: return XML in JSON')] },
  { method: 'get', path: '/api/invoices/{id}/zugferd', tag: "Invoices & products", summary: 'Get ZUGFeRD 2.3 / Factur-X: archived invoice PDF with embedded CII XML', query: [q('profile', 'en16931 (default) or xrechnung'), q('format', 'json: include XML and checksum in JSON'), q('include_pdf', '1: include the PDF as base64 with format=json'), q('download', '1: download the file')] },
  { method: 'get', path: '/api/invoices/{id}/einvoice/check', tag: "Invoices & products", summary: 'Preview validation of an e-invoice' },
  { method: 'get', path: '/api/invoices/{id}/documents', tag: "Invoices & products", summary: 'List archived invoice files (SHA-256, retention)' },
  { method: 'get', path: '/api/invoices/{id}/audit', tag: "Invoices & products", summary: 'Get the immutable invoice audit log' },
  { method: 'get', path: '/api/invoices/{id}/verify', tag: "Invoices & products", summary: 'Verify the checksum against the finalized version' },
  { method: 'post', path: '/api/invoices/vat-check', tag: "Invoices & products", summary: 'Validate a VAT ID (format, optionally with VIES)', body: obj({ vat_id: s() }, ['vat_id']) },
  { method: 'get', path: '/api/invoice-settings', tag: "Invoices & products", summary: 'Get invoice settings, numbering sequences, and tax treatments' },
  { method: 'put', path: '/api/invoice-settings', tag: "Invoices & products", summary: 'Save sender, bank, tax, validation, and numbering settings', body: anyObj() },
  { method: 'get', path: '/api/products', tag: "Invoices & products", summary: "Products", response: arr(ref('Product')) },
  { method: 'get', path: '/api/subscriptions', tag: "Invoices & products", summary: 'List subscription invoices' },
  { method: 'get', path: '/api/contracts', tag: "Contracts", summary: 'List contracts and templates', query: [q('kind', 'template = templates only')] },
  { method: 'post', path: '/api/contracts', tag: "Contracts", summary: 'Create a contract from a template', body: obj({ template_id: s(), contact_id: s() }) },

  // Tags & fields
  { method: 'get', path: '/api/tags', tag: 'Tags & fields', summary: 'List tags and their counts', response: arr(ref('Tag')) },
  { method: 'post', path: '/api/tags', tag: 'Tags & fields', summary: "Create a tag", body: obj({ name: s() }, ['name']) },
  { method: 'get', path: '/api/custom-fields', tag: 'Tags & fields', summary: "List custom fields", response: arr(ref('CustomField')) },
  { method: 'post', path: '/api/custom-fields', tag: 'Tags & fields', summary: 'Create a custom field', body: obj({ label: s(), key: s(), type: s(), options: arr(s()) }, ['label']) },

  // Outgoing webhooks (classic)
  { method: 'get', path: '/api/webhooks', tag: 'Webhooks', summary: 'List outgoing webhooks (each event is sent as a JSON POST)', response: arr(ref('Webhook')) },
  { method: 'post', path: '/api/webhooks', tag: 'Webhooks', summary: 'Create an outgoing webhook', body: obj({ url: s(), events: arr(s()) }, ['url']), response: ref('Webhook') },
  { method: 'delete', path: '/api/webhooks/{id}', tag: 'Webhooks', summary: 'Delete an outgoing webhook' },

  // REST hooks
  { method: 'get', path: '/api/hooks/triggers', tag: 'REST hooks', summary: 'List available triggers', response: arr(ref('HookTrigger')) },
  { method: 'get', path: '/api/hooks/triggers/{key}/sample', tag: 'REST hooks', summary: 'Get sample data (recent real events, or an example when none are available)', response: arr(ref('HookPayload')) },
  { method: 'get', path: '/api/hooks', tag: 'REST hooks', summary: 'List subscriptions', query: [q('event', "Trigger"), q('source', 'zapier | make | n8n | api')], response: arr(ref('HookSubscription')) },
  { method: 'post', path: '/api/hooks', tag: 'REST hooks', summary: 'Create a subscription', body: ref('HookSubscriptionInput'), response: ref('HookSubscription') },
  { method: 'get', path: '/api/hooks/{id}', tag: 'REST hooks', summary: 'Get a subscription', response: ref('HookSubscription') },
  { method: 'patch', path: '/api/hooks/{id}', tag: 'REST hooks', summary: 'Pause or resume a subscription, or update its filters', body: obj({ status: s(undefined, { enum: ['active', 'paused'] }), label: s(), filters: anyObj() }), response: ref('HookSubscription') },
  { method: 'delete', path: '/api/hooks/{id}', tag: 'REST hooks', summary: 'Unsubscribe', response: ref('Ok') },
  { method: 'post', path: '/api/hooks/{id}/test', tag: 'REST hooks', summary: 'Send a sample event now', response: ref('HookDelivery') },
  { method: 'get', path: '/api/hooks/deliveries', tag: 'REST hooks', summary: 'List delivery logs', query: [q('hook_id', "Subscription"), q('status', 'success | retrying | failed | gone | cancelled'), q('event', "Trigger"), q('limit', 'Maximum 200', { type: 'integer' }), q('offset', 'Result offset', { type: 'integer' })], response: obj({ total: i(), deliveries: arr(ref('HookDelivery')), counts_7d: anyObj() }) },
  { method: 'get', path: '/api/hooks/deliveries/{id}', tag: 'REST hooks', summary: 'Get a delivery with its payload and response', response: ref('HookDelivery') },
  { method: 'post', path: '/api/hooks/deliveries/{id}/retry', tag: 'REST hooks', summary: 'Retry delivery now', response: ref('HookDelivery') },
  { method: 'get', path: '/api/hooks/actions', tag: 'REST hook actions', summary: 'List available actions and fields' },
  ...HOOK_ACTIONS.map(
    (a): RouteDoc => ({
      method: 'post',
      path: `/api/hooks/actions/${a.key}`,
      tag: 'REST hook actions',
      summary: a.label,
      description: a.description,
      operationId: `action_${a.key}`,
      body: { type: 'object', properties: Object.fromEntries(a.fields.map((f) => [f.key, fieldSchema(f)])), required: a.fields.filter((f) => f.required).map((f) => f.key) },
    }),
  ),
  { method: 'get', path: '/api/hooks/search/contacts', tag: "Search", summary: 'Find contacts', query: [q('id', 'Contact ID'), q('email', 'Email'), q('phone', "Phone"), q('q', 'Search text')], response: arr(ref('Contact')) },
  { method: 'get', path: '/api/hooks/search/opportunities', tag: "Search", summary: 'Find deals', query: [q('id', 'ID'), q('contact_id', "Contact"), q('email', 'Contact email'), q('status', 'Status'), q('q', 'Name contains')], response: arr(ref('Opportunity')) },

  // Sales (docs/sales.md)
  { method: 'get', path: '/api/sequences', tag: "Sales", summary: 'Sales sequences with status and metrics' },
  { method: 'post', path: '/api/sequences', tag: "Sales", summary: 'Create a sequence draft (individual outreach requires legal_ack)', body: obj({ name: s(), mode: s(undefined, { enum: ['marketing', 'individual'] }), legal_ack: b(), steps: arr(anyObj('type email|task|call|linkedin, delay_days, subject, body …')), settings: anyObj('Send times and stop rules') }, ['name', 'steps']) },
  { method: 'get', path: '/api/sequences/{id}', tag: "Sales", summary: 'Sequence steps and metrics (human opens only)' },
  { method: 'post', path: '/api/sequences/{id}/enroll', tag: "Sales", summary: 'Enroll contacts and return skipped contacts with reasons', body: obj({ contact_ids: arr(s()), tag: s(), smart_list_id: s(), user_id: s('Sender (requires a key)'), deal_id: s(), source: s() }) },
  { method: 'get', path: '/api/opportunities/{id}/lines', tag: "Sales", summary: 'List deal line items and totals' },
  { method: 'put', path: '/api/opportunities/{id}/lines', tag: "Sales", summary: 'Set deal line items; the deal value becomes their net total', body: obj({ lines: arr(anyObj('name, qty, price_cents, discount_type none|percent|amount, discount_value, tax_rate, product_id')) }, ['lines']) },
  { method: 'get', path: '/api/quotes', tag: "Sales", summary: 'List quotes (filter by deal_id or status)', query: [q('deal_id', 'Deal ID'), q('status', 'draft | sent | viewed | accepted | declined | expired | void')] },
  { method: 'post', path: '/api/quotes', tag: "Sales", summary: 'Create a quote from a deal (copies its line items)', body: obj({ deal_id: s(), title: s() }, ['deal_id']) },
  { method: 'get', path: '/api/quotes/{id}', tag: "Sales", summary: 'Get a quote with variants, totals, and a link to its public page' },
  { method: 'post', path: '/api/quotes/{id}/send', tag: "Sales", summary: 'Number and email a quote', body: obj({ subject: s(), body: s(), channel: s(undefined, { enum: ['email', 'sms'] }), deliver: b('false = approve only and return the link') }) },
  { method: 'get', path: '/api/contact-duplicates', tag: "Sales", summary: 'Find possible duplicate groups', query: [q('min', 'high = high-confidence matches only')] },
  { method: 'get', path: '/api/quotas', tag: "Sales", summary: 'Quotas and attainment by person and team', query: [q('period', 'month | quarter'), q('metric', 'won_value | won_count'), q('start', 'First day of the period (YYYY-MM-DD)')] },
  { method: 'get', path: '/api/leaderboard', tag: "Sales", summary: 'Leaderboard by closed-won results', query: [q('period', 'month | quarter'), q('metric', 'won_value | won_count'), q('scope', 'user | team')] },

  ...SEPA_DOCS,
  ...STORE_DOCS,

  // Spec itself
  { method: 'get', path: '/api/openapi.json', tag: 'Reference', summary: 'This API description (OpenAPI 3.1)', auth: 'public' },
  { method: 'get', path: '/api/docs.html', tag: 'Reference', summary: 'API reference website', auth: 'public' },
];

const TAG_ORDER = ["Sub-account", "Contacts", "Tasks", 'Pipelines & Deals', 'Calendars & appointments', "Messages", 'Workflows', 'Templates & campaigns', "Forms", "Invoices & products", "Contracts", 'SEPA', "Sales", 'Tags & fields', 'Webhooks', 'REST hooks', 'REST hook actions', "Search", 'Incoming webhooks', 'Public', 'Reference'];

const opId = (r: RouteDoc) => r.operationId ?? `${r.method}_${r.path.replace(/^\//, '').replace(/\{(\w+)\}/g, 'by_$1').replace(/[^a-zA-Z0-9]+/g, '_').replace(/_$/, '')}`;

export function buildOpenApi(baseUrl: string) {
  const paths: Record<string, Record<string, any>> = {};
  for (const r of ROUTE_DOCS) {
    const params: Param[] = [...(r.path.match(/\{(\w+)\}/g) ?? []).map((m): Param => ({ name: m.slice(1, -1), in: 'path', required: true, schema: { type: 'string' }, description: ID(m.slice(1, -1)) })), ...(r.query ?? [])];
    const op: Record<string, any> = {
      operationId: opId(r),
      tags: [r.tag],
      summary: r.summary,
      ...(r.description ? { description: r.description } : {}),
      ...(params.length ? { parameters: params } : {}),
      ...(r.body ? { requestBody: { required: true, content: { 'application/json': { schema: r.body } } } } : {}),
      responses: {
        '200': { description: 'OK', content: { 'application/json': { schema: r.response ?? anyObj() } } },
        ...(r.auth === 'public' ? {} : { '401': { description: 'Key is missing or invalid', content: { 'application/json': { schema: ref('Error') } } } }),
        '400': { description: 'Invalid input', content: { 'application/json': { schema: ref('Error') } } },
      },
    };
    if (r.auth === 'public' || r.auth === 'signed') op.security = [];
    (paths[r.path] ??= {})[r.method] = op;
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'HyperLevel REST-API',
      version: APP_VERSION,
      description:
        'Public REST API and REST hooks (Zapier, Make, n8n). Authenticate with `Authorization: Bearer <key>`: use a sub-account key (`pghl_…`, Settings → API & Webhooks) or an agency key (`pghla_…`, Agency → API & MCP) with the `x-location-id` header. All responses are JSON; errors use `{ "error": "…" }`.',
    },
    servers: [{ url: baseUrl }],
    security: [{ bearerAuth: [] }],
    tags: TAG_ORDER.map((name) => ({ name })),
    paths,
    webhooks: {
      restHook: {
        post: {
          summary: 'Zustellung an eine abonnierte URL',
          description: `Headers: x-pghl-signature = sha256(secret + body) (hex), x-pghl-event, x-pghl-delivery, x-pghl-hook, x-pghl-attempt. 2xx = delivered; 410 = subscription is disabled after 3 attempts; network errors, 408, 429, and 5xx are retried up to 6 times (1 min, 5 min, 30 min, 2 hours, 6 hours). Triggers: ${HOOK_TRIGGERS.map((t) => t.key).join(', ')}.`,
          requestBody: { content: { 'application/json': { schema: ref('HookPayload') } } },
          responses: { '200': { description: 'Angenommen' }, '410': { description: 'Ziel existiert nicht mehr' } },
        },
      },
    },
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', description: 'pghl_… (sub-account) or pghla_… (agency; requires x-location-id)' },
        locationHeader: { type: 'apiKey', in: 'header', name: 'x-location-id', description: 'Sub-account for agency keys' },
      },
      schemas: SCHEMAS,
    },
  };
}

// --- HTML reference ------------------------------------------------------------------------

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const slug = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function resolve(spec: any, schema: any): any {
  if (schema?.$ref) return spec.components.schemas[schema.$ref.split('/').pop()];
  return schema;
}

function typeOf(spec: any, schema: any): string {
  if (!schema) return '';
  if (schema.$ref) return schema.$ref.split('/').pop();
  if (schema.oneOf) return schema.oneOf.map((x: any) => typeOf(spec, x)).join(' | ');
  if (schema.anyOf) return schema.anyOf.map((x: any) => typeOf(spec, x)).join(' | ');
  if (schema.type === 'array') return `${typeOf(spec, schema.items)}[]`;
  return Array.isArray(schema.type) ? schema.type.join(' | ') : (schema.type ?? '');
}

function fieldsTable(spec: any, schema: any): string {
  const sc = resolve(spec, schema);
  if (!sc?.properties) return sc?.description ? `<p class="muted">${esc(sc.description)}</p>` : '';
  const req: string[] = sc.required ?? [];
  const rows = Object.entries<any>(sc.properties)
    .map(([k, v]) => `<tr><td><code>${esc(k)}</code>${req.includes(k) ? ' <span class="req">Required</span>' : ''}</td><td class="muted">${esc(typeOf(spec, v))}</td><td>${esc([v.title, v.description, v.enum ? `(${v.enum.join(', ')})` : ''].filter(Boolean).join(' – '))}</td></tr>`)
    .join('');
  return `<table><tbody>${rows}</tbody></table>`;
}

function example(baseUrl: string, method: string, path: string, op: any, spec: any): string {
  const url = `${baseUrl}${path.replace(/\{(\w+)\}/g, '<$1>')}`;
  const auth = op.security && !op.security.length ? '' : ' \\\n  -H "Authorization: Bearer $KEY"';
  const body = op.requestBody ? resolve(spec, op.requestBody.content['application/json'].schema) : undefined;
  let data = '';
  if (body?.properties) {
    const ex: Record<string, any> = {};
    for (const k of (body.required?.length ? body.required : Object.keys(body.properties)).slice(0, 3)) ex[k] = body.properties[k]?.enum?.[0] ?? (typeOf(spec, body.properties[k]).endsWith('[]') ? [] : typeOf(spec, body.properties[k]) === 'number' ? 1 : '…');
    data = ` \\\n  -H 'content-type: application/json' -d '${JSON.stringify(ex)}'`;
  }
  return `curl -X ${method.toUpperCase()} "${url}"${auth}${data}`;
}

export function renderDocsHtml(spec: ReturnType<typeof buildOpenApi>, brand = 'HyperLevel'): string {
  const base = spec.servers[0].url;
  const byTag = new Map<string, { method: string; path: string; op: any }[]>();
  for (const [path, ops] of Object.entries(spec.paths)) for (const [method, op] of Object.entries<any>(ops)) (byTag.get(op.tags[0]) ?? byTag.set(op.tags[0], []).get(op.tags[0])!).push({ method, path, op });
  const tags = spec.tags.map((t) => t.name).filter((t) => byTag.has(t));
  const toc = tags.map((t) => `<a href="#${slug(t)}">${esc(t)} <span class="muted">${byTag.get(t)!.length}</span></a>`).join('');
  const sections = tags
    .map((t) => {
      const ops = byTag
        .get(t)!
        .map(({ method, path, op }) => {
          const params = (op.parameters ?? []).filter((p: Param) => p.in !== 'path');
          return `<details class="op" id="${esc(op.operationId)}"><summary><span class="m ${method}">${method.toUpperCase()}</span> <code>${esc(path)}</code> <span class="sum">${esc(op.summary)}</span>${op.security && !op.security.length ? ' <span class="pub">No key required</span>' : ''}</summary>
<div class="body">${op.description ? `<p>${esc(op.description).replace(/`([^`]+)`/g, '<code>$1</code>')}</p>` : ''}
${params.length ? `<h4>Parameters</h4><table><tbody>${params.map((p: Param) => `<tr><td><code>${esc(p.name)}</code></td><td class="muted">${esc(p.in)}</td><td>${esc(p.description)}</td></tr>`).join('')}</tbody></table>` : ''}
${op.requestBody ? `<h4>Body (JSON)</h4>${fieldsTable(spec, op.requestBody.content['application/json'].schema)}` : ''}
<h4>Example</h4><pre>${esc(example(base, method, path, op, spec))}</pre></div></details>`;
        })
        .join('\n');
      return `<section id="${slug(t)}"><h2>${esc(t)}</h2>${ops}</section>`;
    })
    .join('\n');
  const triggers = HOOK_TRIGGERS.map((tr) => `<tr><td><code>${esc(tr.key)}</code></td><td>${esc(tr.label)}</td><td class="muted">${esc(tr.description)}</td></tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(brand)} – API reference</title><meta name="robots" content="noindex">
<style>
:root{--bg:#f6f7fb;--panel:#fff;--text:#111827;--muted:#6b7280;--line:#e5e7eb;--brand:#2563eb;--code:#f1f5f9;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--bg:#0b1020;--panel:#121a2e;--text:#e5e7eb;--muted:#94a3b8;--line:#233049;--brand:#60a5fa;--code:#0f172a;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:14px/1.5 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
.wrap{display:grid;grid-template-columns:240px 1fr;max-width:1200px;margin:0 auto;gap:24px;padding:24px 16px}
nav{position:sticky;top:16px;align-self:start;display:flex;flex-direction:column;gap:2px;max-height:calc(100vh - 32px);overflow:auto}
nav a{color:var(--text);text-decoration:none;padding:5px 10px;border-radius:8px;display:flex;justify-content:space-between}nav a:hover{background:var(--panel)}
h1{font-size:24px;margin:0 0 6px}h2{font-size:18px;margin:28px 0 10px}h4{margin:14px 0 6px;font-size:13px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
.muted{color:var(--muted)}code{font:12px ui-monospace,Menlo,monospace;background:var(--code);padding:1px 5px;border-radius:5px}
pre{background:var(--code);padding:10px 12px;border-radius:8px;overflow-x:auto;font:12px/1.5 ui-monospace,Menlo,monospace;white-space:pre}
.card,.op{background:var(--panel);border:1px solid var(--line);border-radius:10px}.card{padding:16px}.op{margin:8px 0}
.op summary{cursor:pointer;padding:10px 12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;list-style:none}.op summary::-webkit-details-marker{display:none}
.op .body{padding:0 14px 12px;border-top:1px solid var(--line)}.sum{color:var(--muted)}
.m{font:700 11px ui-monospace,Menlo,monospace;padding:3px 7px;border-radius:6px;color:#fff;min-width:58px;text-align:center}
.m.get{background:#059669}.m.post{background:#2563eb}.m.patch{background:#d97706}.m.put{background:#7c3aed}.m.delete{background:#dc2626}
.pub,.req{font-size:11px;font-weight:600;padding:1px 7px;border-radius:99px;background:var(--code);color:var(--muted)}.req{color:#b45309}
table{width:100%;border-collapse:collapse}td{padding:6px 8px;border-bottom:1px solid var(--line);vertical-align:top}tr:last-child td{border-bottom:0}
a{color:var(--brand)}
@media (max-width:800px){.wrap{grid-template-columns:1fr}nav{position:static;max-height:none;flex-direction:row;flex-wrap:wrap}}
</style></head><body><div class="wrap"><nav><strong style="padding:5px 10px">${esc(brand)} API</strong>${toc}<a href="/api/openapi.json">openapi.json ↗</a></nav><main>
<h1>API reference</h1><p class="muted">Base URL <code>${esc(base)}</code> · OpenAPI 3.1: <a href="/api/openapi.json">/api/openapi.json</a> (import into Postman, Insomnia, or n8n)</p>
<div class="card"><h4 style="margin-top:0">Authentication</h4><p>Header <code>Authorization: Bearer pghl_…</code> — get a key from <b>Settings → API &amp; Webhooks</b> (applies to one sub-account). Agency keys (<code>pghla_…</code>, <b>Agency → API &amp; MCP</b>) also require <code>x-location-id: &lt;Sub-Account-ID&gt;</code>. Errors use <code>{"error":"…"}</code> with an HTTP status.</p>
<h4>REST hooks (Zapier, Make, n8n)</h4><p><code>POST /api/hooks</code> with <code>{"target_url":"https://…","event":"contact.created"}</code> subscribes to a trigger. Use <code>DELETE /api/hooks/&lt;id&gt;</code> to unsubscribe. Each delivery includes <code>x-pghl-signature = sha256(secret + body)</code>; retries happen after 1 min, 5 min, 30 min, 2 hours, and 6 hours. Three 410 responses disable the subscription.</p>
<table><tbody>${triggers}</tbody></table></div>
${sections}</main></div></body></html>`;
}
